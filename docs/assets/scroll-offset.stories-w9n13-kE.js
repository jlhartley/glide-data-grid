import{R as e}from"./iframe-DfRh_yc-.js";import{D as s}from"./data-editor-all-_qs8WSqf.js";import{B as a,D as l,P as n,u as c,d as m}from"./utils-CP38F7qL.js";import{S as i}from"./story-utils-Cg7_lKB-.js";import"./lodash-DadgFcCo.js";import"./preload-helper-PPVm8Dsz.js";import"./image-window-loader-D_BQ4yff.js";import"./throttle-BXz_YIS6.js";import"./marked.esm-BQFx1l4-.js";import"./flatten-Bkiu9yyF.js";import"./scrolling-data-grid-BlFEg0ju.js";import"./isArray-DSnYbd0-.js";import"./useResizeDetector-DSzS4KVJ.js";const M={title:"Glide-Data-Grid/DataEditor Demos",decorators:[t=>e.createElement(i,null,e.createElement(a,{title:"Scroll Offset",description:e.createElement(l,null,"The ",e.createElement(n,null,"rowGrouping")," prop can be used to group and even fold rows.")},e.createElement(t,null)))]},r=()=>{const{cols:t,getCellContent:o}=c(100);return e.createElement(s,{...m,height:"100%",rowMarkers:"both",scrollOffsetY:400,getCellContent:o,columns:t,rows:1e3})};r.parameters={...r.parameters,docs:{...r.parameters?.docs,source:{originalSource:`() => {
  const {
    cols,
    getCellContent
  } = useMockDataGenerator(100);
  const rows = 1000;
  return <DataEditor {...defaultProps} height="100%" rowMarkers="both" scrollOffsetY={400} getCellContent={getCellContent} columns={cols}
  // verticalBorder={false}
  rows={rows} />;
}`,...r.parameters?.docs?.source}}};const P=["ScrollOffset"];export{r as ScrollOffset,P as __namedExportsOrder,M as default};
