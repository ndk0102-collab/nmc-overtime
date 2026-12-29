/* 저장은 내 컴퓨터의 파일(.nmc.json)로 */
var NMC_SHOT=!1,NMC_GEN=!1,nmcGenPo={d:1,q:2},nmcThLn=!1;
var nmcHas=()=>p.zones.length||p.items.length||p.motifs.length||p.lines.length||p.drawing&&(p.drawing.entities.length||p.drawing.image);
function nmcSaveF(){nmcHas()?r0():ft("저장할 내용이 없습니다. 도면을 열거나 선 · 구역을 그려 주십시오",!0)}
/* 위쪽 단추 줄: 자리가 모자라면 덜 쓰는 단추부터 글자를 감추고 그림만 남김 */
var NMC_TF=[["b3d","nolg"],["bPng"],["bPrint"],["bPdf"],["bHelp"],["b3d"],["bNew"],["bHist"],["bOpen"],["bSave"]],nmcTfK="";
function nmcTopFit(){let t=P("top"),b=t&&t.querySelector(".tb"),n=P("projName");if(!b||innerWidth<=760)return;let k=innerWidth+"|"+n.value;if(k===nmcTfK)return;nmcTfK=k;for(let[id]of NMC_TF)P(id).classList.remove("nolb","nolg");t.classList.remove("tiny");
  let ok=()=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().right<=t.getBoundingClientRect().right-8&&(n.scrollWidth<=n.clientWidth+1||n.clientWidth>=206);for(let[id,m]of NMC_TF){if(ok())return;P(id).classList.add(m||"nolb")}ok()||t.classList.add("tiny")}
addEventListener("resize",nmcTopFit);P("projName").addEventListener("input",nmcTopFit);document.fonts&&document.fonts.ready.then(()=>{nmcTfK="";nmcTopFit()});
