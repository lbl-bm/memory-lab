import {createHash} from 'node:crypto';

export const capabilityVersion='closed-writer-census/1';
export const unavailable='listener-observation-capability-unavailable';
export const evidenceLimit=32;
const hash=s=>createHash('sha256').update(s.replaceAll('\r\n','\n')).digest('hex');
// Closed, reviewed writer/markup pairs. Only the isolated collector may issue this
// capability. No third-party script, inline writer, other realm or previously live page.
const admitted=new Map([
  ['ebf67fa984f395b017f329dd29e2cbbf675f6a0df356c940b398b479a2d84501','1673907b524cfffd94d91960674cad84d0ba2850b2712da24e098478c64e1c11'],
  ['f36f0d4bd70e80bf93566d9de171aff3fa9730fdb06367bead3a5800726936dc','1673907b524cfffd94d91960674cad84d0ba2850b2712da24e098478c64e1c11'],
  ['f8e6d4259ffa23ef42e0d6275ee9c831f03417a6e68a59f1f55ec81286e52de5','359a8f86aa9caee420acaeb8b1ba4f16163959062a3b023865e68715d6209951'],
  ['3d391458d42f620c8ae4ae4f2ea96e1508367389f6789f9ec7c7d9cf492e5214','36d68e6938460cd46fc6c0e8ea0926c73f77d4c293ad498ec7526b350a2961e3'],
  ['39deff32bcfab9b2f15075ea1daea568008aa68dcab4b6f5ae288e2cc30fdc06','13a011ae0353fc32593f91bc1f8ab3c4ec41b45de0c9d2c883bc2113882a90ab'],
  ['2dbe54346fed4e7a75c47e32fead16b556b9ad46575f5899b892c8c87833446f','db29ffb4fbf1de1d85eee21bdf85592acc896fd332444e70a99a23dfd7fb5e65'],
  ['1a540072b8bab62b74a382f2129a221d5f9b09994de0119c2c9d0bf7baada643','13a011ae0353fc32593f91bc1f8ab3c4ec41b45de0c9d2c883bc2113882a90ab']
]);
export function approvedSource(html,scripts){
  if(scripts.length!==2||!scripts[0].startsWith('window.settings=')||!scripts[0].endsWith(';'))return null;
  let config;
  try{config=JSON.parse(scripts[0].slice('window.settings='.length,-1));}catch{return null;}
  if(!config||Array.isArray(config)||Object.getPrototypeOf(config)!==Object.prototype||
      Object.entries(config).some(([k,v])=>!/^\w+$/.test(k)||['__proto__','constructor','prototype'].includes(k)||
        !['string','boolean','number'].includes(typeof v)))return null;
  const program=hash(scripts[1]),markup=hash(html);
  return admitted.get(program)===markup?{program,markup}:null;
}
export function validSource(proof){return !!proof&&admitted.get(proof.program)===proof.markup&&admitted.has(proof.program);}
// Windows checkouts can serve LF or CRLF bytes of the same reviewed program.
// Match the recorded network bytes to that review independently at replay.
const crlf=new Map([
  ['f8e6d4259ffa23ef42e0d6275ee9c831f03417a6e68a59f1f55ec81286e52de5','e4bfae87cc1361f093bfa4843797c4db102b55cb8a413592956a0bfd749d2be1'],
  ['3d391458d42f620c8ae4ae4f2ea96e1508367389f6789f9ec7c7d9cf492e5214','19e3ae460ecdccb57427b73c1c567cb44d6efdff9c9a6e09a8d0dc72a0ca3fc5'],
  ['39deff32bcfab9b2f15075ea1daea568008aa68dcab4b6f5ae288e2cc30fdc06','6168ffdd5b0f55c2fbae0d325a9893e0a73ec4f4673298c2c091f901e5afa362'],
  ['2dbe54346fed4e7a75c47e32fead16b556b9ad46575f5899b892c8c87833446f','8331340b4f8f4454c1109b279983ba114df4a28e5a4035ebdf0ae94b58301507'],
  ['1a540072b8bab62b74a382f2129a221d5f9b09994de0119c2c9d0bf7baada643','f8d2c80b50668738076f5a23ed909ec6da8bee6c38f361ac12705113a8152355'],
  ['359a8f86aa9caee420acaeb8b1ba4f16163959062a3b023865e68715d6209951','e7e3e55ccbd6a523ba9f971766fa3a5c71bfd988439711cdfd185aa3c7a70d42'],
  ['36d68e6938460cd46fc6c0e8ea0926c73f77d4c293ad498ec7526b350a2961e3','d42492587b2247adff8ae0e9e399a92ff4d7f434110fa53721b9ad2b5e8fd8a5'],
  ['13a011ae0353fc32593f91bc1f8ab3c4ec41b45de0c9d2c883bc2113882a90ab','85fd7b980eeff6361fec34dfcc68b04305eeeb853631078a287169dc26a28e0b'],
  ['db29ffb4fbf1de1d85eee21bdf85592acc896fd332444e70a99a23dfd7fb5e65','462a0f6561528ebba0c31bbd2e27a395394a2fba1f3c8c060075e1332fee9975']
]);
const served=(raw,reviewed)=>raw===reviewed||raw===crlf.get(reviewed);
export function admittedHeader(h,p,b){
  return h?.version===capabilityVersion&&validSource(h.source)&&p.scriptDigests?.length===2&&served(p.scriptDigests[1],h.source.program)&&served(p.documentSha256,h.source.markup)&&h.build===p.build&&h.route===p.route&&h.epoch===b.epoch&&
    h.target===b.target&&h.isolate===b.isolate&&h.run===p.observerRun&&
    typeof h.token==='string'&&/^[a-f0-9-]{36}$/.test(h.token)&&h.profile==='fresh-closed-single-document';
}
export const censusKeys=rows=>rows.map(r=>JSON.stringify([r.type,r.capture])).sort();
export function admissiblePage(proof,owner,rows,token,cap=evidenceLimit){
  return proof?.ok===true&&proof.owner===owner&&proof.token===token&&Array.isArray(proof.keys)&&proof.keys.length<=cap&&
    proof.keys.every(k=>typeof k==='string')&&JSON.stringify(proof.keys)===JSON.stringify(censusKeys(rows));
}
