"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const work=process.env.TEST_OUTPUT?path.resolve(process.env.TEST_OUTPUT):path.join(root,"test-results");
fs.mkdirSync(work,{recursive:true});
const context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,"data.js"),"utf8"),context);
const bank=JSON.parse(JSON.stringify(context.window.QUIZ_DATA));
module.exports={root,work,bank};
