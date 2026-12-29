const {minify}=require(process.env.TERSER||'terser');
let b=[];process.stdin.on('data',d=>b.push(d)).on('end',async()=>{
  const src=Buffer.concat(b).toString('utf8');
  const r=await minify(src,{ecma:2020,module:false,toplevel:false,mangle:false,
    compress:{defaults:false,unused:true,dead_code:true,evaluate:true,conditionals:true,reduce_vars:true,passes:3,booleans:false,side_effects:true},
    format:{comments:false,ascii_only:false,max_line_len:4000}});
  process.stdout.write(r.code);
}).on('error',e=>{throw e});
