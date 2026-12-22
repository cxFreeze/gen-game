import{t as e}from"./chunk-CgQDO-0U.js";var o=`sceneUboDeclaration`;var t=`layout(std140,column_major) uniform;uniform Scene {mat4 viewProjection;
#ifdef MULTIVIEW
mat4 viewProjectionR;
#endif 
mat4 view;mat4 projection;vec4 vEyePosition;mat4 inverseProjection;};
`;e.IncludesShadersStore[o]||(e.IncludesShadersStore[o]=t);var r={name:o,shader:t};export{r as t};