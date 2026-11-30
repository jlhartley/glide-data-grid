import{R as e}from"./iframe-CyJSOqmk.js";import{D as s}from"./data-editor-all-B5kb3QAl.js";import{B as n,D as l,u as i,d as m}from"./utils-D8vwl8qS.js";import{S as c}from"./story-utils-BGWyLxpp.js";import"./preload-helper-PPVm8Dsz.js";import"./image-window-loader-V99oYi2D.js";import"./throttle-DUlXXrD3.js";import"./marked.esm-BF2Uuxsy.js";import"./flatten-Igve9LDF.js";import"./scrolling-data-grid-CdnqsLpF.js";import"./isArray-CkeF6EAG.js";import"./useResizeDetector-CEh6tMI9.js";const k={title:"Glide-Data-Grid/DataEditor Demos",decorators:[o=>e.createElement(c,null,e.createElement(n,{title:"Scaled view",description:e.createElement(l,null,"The data editor supports being scaled."),scale:"0.5"},e.createElement(o,null)))]},t=()=>{const{cols:o,getCellContent:r,onColumnResize:a}=i(60);return e.createElement(s,{...m,getCellContent:r,columns:o,rowMarkers:"both",rows:500,onColumnResize:a})};t.parameters={...t.parameters,docs:{...t.parameters?.docs,source:{originalSource:`() => {
  const {
    cols,
    getCellContent,
    onColumnResize
  } = useMockDataGenerator(60);
  return <DataEditor {...defaultProps} getCellContent={getCellContent} columns={cols} rowMarkers="both" rows={500} onColumnResize={onColumnResize} />;
}`,...t.parameters?.docs?.source}}};const z=["ScaledView"];export{t as ScaledView,z as __namedExportsOrder,k as default};
