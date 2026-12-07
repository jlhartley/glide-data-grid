import{R as e}from"./iframe-C5kwa8sR.js";import{D as n}from"./data-editor-all-BrDDNCOb.js";import{B as s,D as a,u as l,d as m}from"./utils-PSCgXsgF.js";import{S as i}from"./story-utils-CI2mWgL-.js";import"./preload-helper-PPVm8Dsz.js";import"./image-window-loader-CVXmrXjZ.js";import"./throttle-x4O739Nk.js";import"./marked.esm-DufhEZ8l.js";import"./flatten-C3XNhrzO.js";import"./scrolling-data-grid-C_HingPd.js";import"./isArray-BidrIUbz.js";import"./useResizeDetector-BIwuZOvu.js";const G={title:"Glide-Data-Grid/DataEditor Demos",decorators:[o=>e.createElement(i,null,e.createElement(s,{title:"One Hundred Thousand Columns",description:e.createElement(a,null,"Data grid supports way more columns than you will ever need. Also this is rendering 10 million cells but that's not important.")},e.createElement(o,null)))]},t=()=>{const{cols:o,getCellContent:r}=l(1e5);return e.createElement(n,{...m,getCellContent:r,columns:o,rows:1e3})};t.parameters={...t.parameters,docs:{...t.parameters?.docs,source:{originalSource:`() => {
  const {
    cols,
    getCellContent
  } = useMockDataGenerator(100_000);
  return <DataEditor {...defaultProps} getCellContent={getCellContent} columns={cols} rows={1000} />;
}`,...t.parameters?.docs?.source}}};const H=["OneHundredThousandCols"];export{t as OneHundredThousandCols,H as __namedExportsOrder,G as default};
