import{R as e}from"./iframe-CyJSOqmk.js";import{D as s}from"./data-editor-all-B5kb3QAl.js";import{B as l,D as m,P as i,u,d as p}from"./utils-D8vwl8qS.js";import{G as d}from"./image-window-loader-V99oYi2D.js";import{S as c}from"./story-utils-BGWyLxpp.js";import"./preload-helper-PPVm8Dsz.js";import"./throttle-DUlXXrD3.js";import"./flatten-Igve9LDF.js";import"./scrolling-data-grid-CdnqsLpF.js";import"./marked.esm-BF2Uuxsy.js";import"./isArray-CkeF6EAG.js";import"./useResizeDetector-CEh6tMI9.js";const x={title:"Glide-Data-Grid/DataEditor Demos",decorators:[t=>e.createElement(c,null,e.createElement(l,{title:"Column Grouping",description:e.createElement(m,null,"Columns in the data grid may be grouped by setting their ",e.createElement(i,null,"group")," ","property.")},e.createElement(t,null)))]},o=()=>{const{cols:t,getCellContent:a}=u(20,!0,!0);return e.createElement(s,{...p,getCellContent:a,onGroupHeaderRenamed:(r,n)=>window.alert(`Please rename group ${r} to ${n}`),columns:t,rows:1e3,getGroupDetails:r=>({name:r,icon:r===""?void 0:d.HeaderCode}),rowMarkers:"both"})};o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`() => {
  const {
    cols,
    getCellContent
  } = useMockDataGenerator(20, true, true);
  return <DataEditor {...defaultProps} getCellContent={getCellContent} onGroupHeaderRenamed={(x, y) => window.alert(\`Please rename group \${x} to \${y}\`)} columns={cols} rows={1000} getGroupDetails={g => ({
    name: g,
    icon: g === "" ? undefined : GridColumnIcon.HeaderCode
  })} rowMarkers="both" />;
}`,...o.parameters?.docs?.source}}};const H=["ColumnGroups"];export{o as ColumnGroups,H as __namedExportsOrder,x as default};
