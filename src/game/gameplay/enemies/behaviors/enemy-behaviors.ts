import type { EnemyBehaviorKind } from '../enemy-type.interface';
import { charger } from './charger';
import type { EnemyBehavior } from './enemy-behavior.interface';
import { fan } from './fan';
import { leaper } from './leaper';
import { ring } from './ring';
import { shooter } from './shooter';
import { sniper } from './sniper';

export const enemyBehaviors: Readonly<Record<EnemyBehaviorKind, EnemyBehavior>> = { shooter, leaper, fan, ring, sniper, charger };
