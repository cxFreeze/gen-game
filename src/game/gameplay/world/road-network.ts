import { distance2D, distanceToSegment, type Point2D } from '../../math/geometry';
import { Random } from '../../math/random';
import { sampleCurve } from '../../math/spline';
import { getChunkKey } from './chunk-coordinates';
import { directionFromAngle } from './compass';
import { worldConfig } from './world-config';
import { ZoneType } from './world-types';

export interface Road {
    /** Main roads lead from the hub to a town, links join the two main roads, branches lead to a hamlet or a camp. */
    readonly kind: 'main' | 'link' | 'branch';
    /** Center line, densely sampled from the road start to its end. */
    readonly points: readonly Point2D[];
    readonly width: number;
}

/** A town, hamlet or camp, at the center of its chunk. */
export interface Site extends Point2D {
    readonly zone: ZoneType;
    /** A hamlet that a main road crosses, rather than one at the end of a branch. */
    readonly isOnMainRoad?: boolean;
}

interface RoadSegment {
    readonly a: Point2D;
    readonly b: Point2D;
    readonly halfWidth: number;
}

const { chunkSize, safeDrawWorldSize, hub, towns, roads, sites } = worldConfig;

/** Roads are indexed in every chunk they come this close to, beyond their edge. */
const chunkIndexMargin = 20;
const mainRoadAttempts = 30;
const linkAttempts = 300;
const siteAttempts = 1000;
/** Whole networks drawn at most, while one misses places or links. */
const networkDraws = 8;
/** The main roads keep this far apart, outside the hub surroundings. */
const mainRoadSpacing = 300;
const hubSurroundings = 600;
/** Where a main road leaves the hub ground. */
const hubExitDistance = hub.radius + 120;
/** Roads fork away from the hub, the towns, the places and the other forks, so that fork bends never overlap or move a place. */
const forkMinDistance = { hub: 800, town: 600, other: roads.forkBendLength + 100 };
const siteMinDistance = { hub: 1100, town: 900, road: 300 };
/** Side and linking roads keep this far from every other road, and away from the places. */
const roadSpacing = 150;
const roadPlaceMargin = 100;
/** Along this length from a fork, a road may run close to the road it leaves or joins. */
const forkLength = 600;

/**
 * The towns, the roads between them and the hub, and the hamlets and monster camps at the end of road branches.
 * Everything is drawn from the world seed: the same seed always gives the same network.
 */
export class RoadNetwork {
    readonly towns: readonly Site[];
    /** Hamlets and monster camps. */
    readonly sites: readonly Site[];
    /** The two main roads first, then the links, then the branches. */
    readonly roads: readonly Road[];
    private readonly segmentsByChunk = new Map<string, RoadSegment[]>();

    constructor() {
        // Towns close to the hub can leave too little room for every place and link: the network is then drawn again.
        let best = new NetworkDraw(0);
        for (let draw = 1; draw < networkDraws && best.missingCount > 0; draw++) {
            const next = new NetworkDraw(draw);
            if (next.missingCount < best.missingCount) {
                best = next;
            }
        }
        this.towns = best.towns;
        this.sites = best.sites;
        this.roads = best.roads;
        this.indexRoads();
    }

    /** Whether a disc around the point touches a road; the point's chunk must hold the whole disc. */
    isNearRoad(point: Point2D, radius: number): boolean {
        const segments = this.segmentsByChunk.get(getChunkKey(point.x, point.y, chunkSize));
        return !!segments?.some(segment => distanceToSegment(point, segment.a, segment.b) < segment.halfWidth + radius);
    }

    private indexRoads() {
        for (const road of this.roads) {
            const halfWidth = road.width / 2;
            const margin = halfWidth + chunkIndexMargin;
            for (let index = 1; index < road.points.length; index++) {
                const segment = { a: road.points[index - 1], b: road.points[index], halfWidth };
                const toChunk = (value: number) => Math.round(value / chunkSize);
                for (let chunkX = toChunk(Math.min(segment.a.x, segment.b.x) - margin); chunkX <= toChunk(Math.max(segment.a.x, segment.b.x) + margin); chunkX++) {
                    for (let chunkY = toChunk(Math.min(segment.a.y, segment.b.y) - margin); chunkY <= toChunk(Math.max(segment.a.y, segment.b.y) + margin); chunkY++) {
                        const key = getChunkKey(chunkX * chunkSize, chunkY * chunkSize, chunkSize);
                        const segments = this.segmentsByChunk.get(key) ?? [];
                        segments.push(segment);
                        this.segmentsByChunk.set(key, segments);
                    }
                }
            }
        }
    }
}

/** One draw of the whole network; `draw` varies every random value. */
class NetworkDraw {
    readonly towns: readonly Site[];
    readonly sites: Site[] = [];
    readonly roads: Road[];
    private linkCount = 0;
    private readonly hubCenter: Point2D = { x: hub.x, y: hub.y };
    /** Untrimmed center lines, and their kinds. */
    private readonly curves: Point2D[][] = [];
    private readonly kinds: Array<Road['kind']> = [];
    private readonly roadPoints = new PointGrid(roadSpacing);
    private readonly forks: Point2D[] = [];
    private readonly bends: ForkBend[] = [];

    constructor(private readonly draw: number) {
        this.towns = [this.pickTown(1), this.pickTown(-1)];
        this.traceMainRoads();
        this.addLinks();
        this.addBranches();
        // Roads are checked on their plain course; the fork bends only move them by a few units.
        this.bends.forEach(bend => this.curves[bend.road] = bendAtFork(this.curves[bend.road], bend));
        this.roads = this.curves.map((curve, index) => ({
            kind: this.kinds[index],
            points: this.kinds[index] === 'main' ? this.trimMainRoad(curve, this.towns[index]) : curve,
            width: roads.width,
        }));
    }

    /** Places and links this draw could not fit. */
    get missingCount(): number {
        return sites.count - this.sites.length + roads.linkCount - this.linkCount;
    }

    private addRoad(kind: Road['kind'], curve: Point2D[]) {
        this.roadPoints.add(curve, this.curves.length);
        this.curves.push(curve);
        this.kinds.push(kind);
    }

    // TOWNS

    /** A chunk of the north (side 1) or south (side −1) half, out of the left third of the world. */
    private pickTown(side: 1 | -1): Site {
        const columns = chunkCenters(-safeDrawWorldSize.length / 2, towns.maxX);
        return {
            x: columns[Random.pickIndex(`town${this.draw}/${side}x`, columns.length)],
            y: side * townRows[Random.pickIndex(`town${this.draw}/${side}y`, townRows.length)],
            zone: ZoneType.town,
        };
    }

    // MAIN ROADS

    /** One curved road from the hub to each town, crossing a few hamlets; another draw is tried while the roads come too close. */
    private traceMainRoads() {
        const [north, south] = this.towns;
        let traces: MainRoadTrace[] = [];
        for (let attempt = 0; attempt < mainRoadAttempts; attempt++) {
            traces = [
                this.traceMainRoad(north, 1, hub.roadExitAngles.north, attempt),
                this.traceMainRoad(south, -1, hub.roadExitAngles.south, attempt),
            ];
            if (traces.every(trace => trace.curve.every(point => isInRoadBounds(point))) && this.areMainRoadsApart(traces[0], traces[1])) {
                break;
            }
        }
        traces.forEach(trace => {
            this.addRoad('main', trace.curve);
            this.sites.push(...trace.hamlets.map(hamlet => ({ ...hamlet, zone: ZoneType.hamlet, isOnMainRoad: true })));
        });
    }

    /**
     * Leaves the hub through its exit gap, then sways from side to side within its half of the world.
     * Some control points move to a chunk center: the road crosses a hamlet there.
     */
    private traceMainRoad(town: Site, side: 1 | -1, exitAngle: number, attempt: number): MainRoadTrace {
        const exitDirection = directionFromAngle(exitAngle);
        const exit = { x: hub.x + exitDirection.x * hubExitDistance, y: hub.y + exitDirection.y * hubExitDistance };
        const controls: Point2D[] = [this.hubCenter, exit];
        const count = Math.max(1, Math.round(distance2D(exit, town) / roads.controlPointSpacing));
        const farthestFromMiddle = safeDrawWorldSize.height / 2 - roads.width - 150;
        const seed = `road${this.draw}/${side}/${attempt}`;
        for (let index = 1; index < count; index++) {
            const ratio = index / count;
            const x = exit.x + (town.x - exit.x) * ratio + Random.randomRange(`${seed}/${index}along`, -1, 1) * roads.swayAlong;
            const y = exit.y + (town.y - exit.y) * ratio + Random.randomRange(`${seed}/${index}across`, -1, 1) * roads.swayAcross;
            controls.push({ x, y: side * Math.min(Math.max(side * y, roads.middleLineMargin), farthestFromMiddle) });
        }
        controls.push(town);

        const hamlets: Point2D[] = [];
        const { min, max } = sites.hamletsPerMainRoad;
        const hamletCount = min + Random.pickIndex(`${seed}hamlets`, max - min + 1);
        const candidates = shuffle(controls.slice(2, -1).map((_, index) => index + 2), `${seed}order`);
        for (const index of candidates) {
            const control = controls[index];
            const hamlet = {
                x: Math.round(control.x / chunkSize) * chunkSize,
                y: side * nearest(townRows, side * control.y),
            };
            if (hamlets.length < hamletCount && this.isHamletSpotFree(hamlet, hamlets)) {
                controls[index] = hamlet;
                hamlets.push(hamlet);
            }
        }
        return { curve: sampleCurve(controls, roads.sampleStep), hamlets };
    }

    private isHamletSpotFree(spot: Point2D, hamlets: readonly Point2D[]): boolean {
        return isChunkInside(spot)
            && distance2D(spot, this.hubCenter) >= siteMinDistance.hub
            && this.towns.every(town => distance2D(spot, town) >= siteMinDistance.town)
            && [...this.sites, ...hamlets].every(other => distance2D(spot, other) >= sites.minSpacing);
    }

    /** The roads, and the hamlets on them, keep apart outside the hub surroundings. */
    private areMainRoadsApart(first: MainRoadTrace, second: MainRoadTrace): boolean {
        const outsideHub = (points: readonly Point2D[]) => points.filter(point => distance2D(point, this.hubCenter) >= hubSurroundings);
        const secondPoints = new PointGrid(mainRoadSpacing);
        secondPoints.add(outsideHub(second.curve), 0);
        const firstPoints = new PointGrid(mainRoadSpacing);
        firstPoints.add(outsideHub(first.curve), 0);
        return outsideHub(first.curve).every(point => !secondPoints.hasPointWithin(point, mainRoadSpacing))
            && first.hamlets.every(hamlet => !secondPoints.hasPointWithin(hamlet, siteMinDistance.road))
            && second.hamlets.every(hamlet => !firstPoints.hasPointWithin(hamlet, siteMinDistance.road));
    }

    /** Main roads stop at the edge of the hub and town plazas. */
    private trimMainRoad(curve: readonly Point2D[], town: Site): Point2D[] {
        return curve.filter(point => distance2D(point, this.hubCenter) >= towns.plazaRadius && distance2D(point, town) >= towns.plazaRadius);
    }

    // LINKS

    /** Roads that fork from one main road and join the other one further toward the towns, both ends as shallow forks. */
    private addLinks() {
        for (let attempt = 0; attempt < linkAttempts && this.linkCount < roads.linkCount; attempt++) {
            const seed = `link${this.draw}/${attempt}`;
            const fromRoad = Random.pickIndex(`${seed}from`, 2);
            const toRoad = 1 - fromRoad;
            const from = this.curves[fromRoad];
            const to = this.curves[toRoad];
            const startIndex = Random.pickIndex(`${seed}along`, from.length);
            const start = from[startIndex];
            const targetX = start.x - Random.randomRange(`${seed}ahead`, roads.linkAhead.min, roads.linkAhead.max);
            const endIndex = to.reduce((best, point, index) => Math.abs(point.x - targetX) < Math.abs(to[best].x - targetX) ? index : best, 0);
            const end = to[endIndex];
            if (!this.isForkFree(start) || !this.isForkFree(end)) {
                continue;
            }
            const length = distance2D(start, end);
            const toEnd = { x: end.x - start.x, y: end.y - start.y };
            const leaveHalfAngle = this.randomForkAngle(`${seed}leave`) / 2;
            const joinHalfAngle = this.randomForkAngle(`${seed}join`) / 2;
            const fromForward = forwardAt(from, startIndex);
            const toForward = forwardAt(to, endIndex);
            const leave = turnToward(fromForward, toEnd, leaveHalfAngle);
            const join = turnToward(toForward, toEnd, joinHalfAngle);
            const afterStart = add(start, leave, length * 0.3);
            const beforeEnd = add(end, join, -length * 0.3);
            const link = sampleCurve([start, afterStart, beforeEnd, end], roads.sampleStep);
            if (this.isRoadFree(link, fromRoad, toRoad)) {
                this.addRoad('link', link);
                this.linkCount++;
                this.forks.push(start, end);
                // The main road bends away from the link where it leaves, and comes in from the other side where it joins.
                this.bends.push(
                    { road: fromRoad, index: startIndex, away: opposite(sideOf(fromForward, leave)), halfAngle: leaveHalfAngle, direction: 1 },
                    { road: toRoad, index: endIndex, away: opposite(sideOf(toForward, { x: beforeEnd.x - end.x, y: beforeEnd.y - end.y })), halfAngle: joinHalfAngle, direction: -1 },
                );
            }
        }
    }

    // BRANCHES

    /**
     * Side roads from random points of the roads, each leading to a hamlet or a camp, until the place count is reached.
     * Most branches leave as a shallow fork, the road bending the other way, so that either could be the road; then they turn away.
     * Some leave at about a right angle. A branch can grow from any earlier road, a link or another branch included.
     */
    private addBranches() {
        for (let attempt = 0; attempt < siteAttempts && this.sites.length < sites.count; attempt++) {
            const seed = `site${this.draw}/${attempt}`;
            const roadIndex = Random.pickIndex(`${seed}road`, this.curves.length);
            const road = this.curves[roadIndex];
            const startIndex = Random.pickIndex(`${seed}along`, road.length);
            const start = road[startIndex];
            if (!this.isForkFree(start)) {
                continue;
            }
            const side: 1 | -1 = Random.randomBool(`${seed}side`, 0.5) ? 1 : -1;
            const forward = forwardAt(road, startIndex);
            const isWide = Random.randomBool(`${seed}wide`, roads.wideForkChance);
            const halfAngle = this.randomForkAngle(`${seed}leave`) / 2;
            const leaveAngle = side * (isWide ? Random.randomRange(`${seed}leave`, roads.wideForkAngle.min, roads.wideForkAngle.max) : halfAngle);
            const turnAngle = leaveAngle + (isWide ? Random.randomRange(`${seed}turn`, -30, 30) : side * Random.randomRange(`${seed}turn`, 20, 70));
            const length = Random.randomRange(`${seed}length`, sites.branchLength.min, sites.branchLength.max);
            const bend = add(start, rotate(forward, leaveAngle), length * 0.4);
            const site = snapToChunk(add(bend, rotate(forward, turnAngle), length * 0.6));
            if (!this.isSiteFree(site, start)) {
                continue;
            }
            const branch = sampleCurve([start, bend, site], roads.sampleStep);
            if (!this.isRoadFree(branch, roadIndex)) {
                continue;
            }
            this.addRoad('branch', branch);
            this.forks.push(start);
            if (!isWide) {
                this.bends.push({ road: roadIndex, index: startIndex, away: opposite(side), halfAngle, direction: 1 });
            }
            this.sites.push({ ...site, zone: Random.randomBool(`${seed}kind`, sites.hamletChance) ? ZoneType.hamlet : ZoneType.camp });
        }
    }

    private isSiteFree(site: Point2D, start: Point2D): boolean {
        return isChunkInside(site)
            && distance2D(site, start) >= sites.branchLength.min / 2
            && distance2D(site, this.hubCenter) >= siteMinDistance.hub
            && this.towns.every(town => distance2D(site, town) >= siteMinDistance.town)
            && this.sites.every(other => distance2D(site, other) >= sites.minSpacing)
            && !this.roadPoints.hasPointWithin(site, siteMinDistance.road);
    }

    // CHECKS

    private randomForkAngle(seed: string): number {
        return Random.randomRange(seed, roads.forkAngle.min, roads.forkAngle.max);
    }

    private isForkFree(point: Point2D): boolean {
        return distance2D(point, this.hubCenter) >= forkMinDistance.hub
            && this.towns.every(town => distance2D(point, town) >= forkMinDistance.town)
            && [...this.sites, ...this.forks].every(other => distance2D(point, other) >= forkMinDistance.other);
    }

    /**
     * A new road stays inside the world, away from the places and from the other roads.
     * Near its start and its end, it may run close to the road it leaves and the road it joins.
     */
    private isRoadFree(curve: readonly Point2D[], leftRoad: number, joinedRoad?: number): boolean {
        const places = [
            ...this.sites.map(site => ({ center: site, radius: placeRadius })),
            ...this.towns.map(town => ({ center: town, radius: chunkSize / 2 })),
            { center: this.hubCenter, radius: hub.radius },
        ];
        const travelled = arcLengths(curve);
        const total = travelled[travelled.length - 1];
        return curve.every((point, index) => {
            const ignored: number[] = [];
            if (travelled[index] < forkLength) {
                ignored.push(leftRoad);
            }
            if (joinedRoad !== undefined && total - travelled[index] < forkLength) {
                ignored.push(joinedRoad);
            }
            return isInRoadBounds(point)
                && places.every(place => distance2D(point, place.center) >= place.radius + roadPlaceMargin)
                && !this.roadPoints.hasPointWithin(point, roadSpacing, ignored);
        });
    }
}

/** How a road bends away at a shallow fork, so that the fork looks like a Y. */
interface ForkBend {
    readonly road: number;
    /** Index of the fork point on the road. */
    readonly index: number;
    /** Side the road moves to: 1 to its left, −1 to its right, looking toward its end. */
    readonly away: 1 | -1;
    /** Angle in degrees between the bent road and its plain course at the fork. */
    readonly halfAngle: number;
    /** 1 bends the road after the fork, where another road leaves it; −1 before it, where another road joins it. */
    readonly direction: 1 | -1;
}

/**
 * Moves the road sideways over `forkBendLength` from the fork: it leaves the fork at `halfAngle` to its course,
 * then eases back onto it. The fork point itself does not move.
 */
function bendAtFork(curve: readonly Point2D[], bend: ForkBend): Point2D[] {
    const travelled = arcLengths(curve);
    const slope = Math.tan(bend.halfAngle * Math.PI / 180);
    const length = roads.forkBendLength;
    return curve.map((point, index) => {
        const along = (travelled[index] - travelled[bend.index]) * bend.direction;
        if (along <= 0 || along >= length) {
            return point;
        }
        // Starts with the full slope and ends flat: s·u·(1 − u/L)².
        const offset = slope * along * (1 - along / length) ** 2;
        return add(point, rotate(forwardAt(curve, index), bend.away * 90), offset);
    });
}

interface MainRoadTrace {
    readonly curve: Point2D[];
    /** Chunk centers the road crosses, where hamlets stand. */
    readonly hamlets: Point2D[];
}

/** Road points sorted into square cells, to find the points near a position quickly. */
class PointGrid {
    private readonly cells = new Map<string, Array<{ point: Point2D; road: number }>>();

    constructor(private readonly cellSize: number) { }

    add(points: readonly Point2D[], road: number) {
        for (const point of points) {
            const key = this.getKey(Math.floor(point.x / this.cellSize), Math.floor(point.y / this.cellSize));
            const cell = this.cells.get(key) ?? [];
            cell.push({ point, road });
            this.cells.set(key, cell);
        }
    }

    hasPointWithin(point: Point2D, distance: number, ignoredRoads: readonly number[] = []): boolean {
        const reach = Math.ceil(distance / this.cellSize);
        const cellX = Math.floor(point.x / this.cellSize);
        const cellY = Math.floor(point.y / this.cellSize);
        for (let x = cellX - reach; x <= cellX + reach; x++) {
            for (let y = cellY - reach; y <= cellY + reach; y++) {
                if (this.cells.get(this.getKey(x, y))?.some(other => !ignoredRoads.includes(other.road) && distance2D(point, other.point) < distance)) {
                    return true;
                }
            }
        }
        return false;
    }

    private getKey(cellX: number, cellY: number) {
        return `${cellX}/${cellY}`;
    }
}

/** Places keep this clear of the roads that do not lead to them. */
const placeRadius = Math.max(sites.hamletRadius, sites.campRadius);

/** Centers of the chunks lying fully between min and max on one axis. */
function chunkCenters(min: number, max: number): number[] {
    const centers: number[] = [];
    for (let center = Math.ceil((min + chunkSize / 2) / chunkSize) * chunkSize; center + chunkSize / 2 <= max; center += chunkSize) {
        centers.push(center);
    }
    return centers;
}

/** Chunk rows of the north half, by distance from the middle line; the south half mirrors them. */
const townRows = chunkCenters(0, safeDrawWorldSize.height / 2);

function nearest(values: readonly number[], target: number): number {
    return values.reduce((best, value) => Math.abs(value - target) < Math.abs(best - target) ? value : best);
}

function snapToChunk(point: Point2D): Point2D {
    return { x: Math.round(point.x / chunkSize) * chunkSize, y: Math.round(point.y / chunkSize) * chunkSize };
}

function isChunkInside(center: Point2D): boolean {
    return Math.abs(center.x) + chunkSize / 2 <= safeDrawWorldSize.length / 2 && Math.abs(center.y) + chunkSize / 2 <= safeDrawWorldSize.height / 2;
}

function isInRoadBounds(point: Point2D): boolean {
    return Math.abs(point.x) < safeDrawWorldSize.length / 2 - roads.width && Math.abs(point.y) < safeDrawWorldSize.height / 2 - roads.width;
}

/** Unit direction of the curve at a point, toward its end. */
function forwardAt(curve: readonly Point2D[], index: number): Point2D {
    const before = curve[Math.max(0, index - 1)];
    const after = curve[Math.min(curve.length - 1, index + 1)];
    const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    return { x: (after.x - before.x) / length, y: (after.y - before.y) / length };
}

/** Turns a direction by an angle in degrees, counterclockwise in gameplay coordinates. */
function rotate(direction: Point2D, angle: number): Point2D {
    const radians = angle * Math.PI / 180;
    return {
        x: direction.x * Math.cos(radians) - direction.y * Math.sin(radians),
        y: direction.x * Math.sin(radians) + direction.y * Math.cos(radians),
    };
}

/** 1 when the vector points to the left of the direction, −1 to its right. */
function sideOf(direction: Point2D, vector: Point2D): 1 | -1 {
    return direction.x * vector.y - direction.y * vector.x >= 0 ? 1 : -1;
}

function opposite(side: 1 | -1): 1 | -1 {
    return side === 1 ? -1 : 1;
}

/** Turns a direction by an angle, toward whichever side faces the target. */
function turnToward(direction: Point2D, target: Point2D, angle: number): Point2D {
    const left = rotate(direction, angle);
    const right = rotate(direction, -angle);
    return left.x * target.x + left.y * target.y >= right.x * target.x + right.y * target.y ? left : right;
}

function add(point: Point2D, direction: Point2D, length: number): Point2D {
    return { x: point.x + direction.x * length, y: point.y + direction.y * length };
}

/** Distance travelled along the curve up to each point. */
function arcLengths(curve: readonly Point2D[]): number[] {
    const lengths = [0];
    for (let index = 1; index < curve.length; index++) {
        lengths.push(lengths[index - 1] + distance2D(curve[index - 1], curve[index]));
    }
    return lengths;
}

/** The values in a seeded random order. */
function shuffle<T>(values: readonly T[], seed: string): T[] {
    const shuffled = [...values];
    for (let index = shuffled.length - 1; index > 0; index--) {
        const other = Random.pickIndex(`${seed}${index}`, index + 1);
        [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
    }
    return shuffled;
}
