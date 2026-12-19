const NCBL_ENDPOINT='https://clientlogsf.music.163.com/api/clientlog/encrypt/upload?multiupload=true';
function base64Bytes(bytes){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let result='';for(let i=0;i<bytes.length;i+=3){const n=(bytes[i]<<16)|((bytes[i+1]||0)<<8)|(bytes[i+2]||0);result+=alphabet[n>>>18&63]+alphabet[n>>>12&63]+(i+1<bytes.length?alphabet[n>>>6&63]:'=')+(i+2<bytes.length?alphabet[n&63]:'=');}return result;}
function decodeBase64(value){if(typeof value!=='string'||value.length>270000||value.length%4||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))problem('INVALID_RESPONSE');const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',bytes=[];let bits=0,buffer=0;for(const c of value){if(c==='=')break;buffer=(buffer<<6)|alphabet.indexOf(c);bits+=6;if(bits>=8){bits-=8;bytes.push(buffer>>>bits&255);}}return bytes;}
function historySource(p){const songId=id(p.songId),reliable=/^[1-9][0-9]{0,18}$/.test(String(p.sourceId||''))&&['list','album','artist','track'].includes(p.source);return {songId,source:reliable?p.source:'track',sourceId:reliable?String(p.sourceId):songId};}
function historySessions(state){return parseJson(state.store.ncblSessions,[]).filter(value=>value&&typeof value==='object').slice(-2);}
function historySessionKey(p){return id(p.songId)+':'+integer(p.startedAtMs,0,1,Number.MAX_SAFE_INTEGER);}
function mobileSnapshotHistory(context,state){const p=state.params.parameters,identity=historySource(p),device=object(context.device),fields={...object(context.config),...state.store},musicU=token(cookie(context,state.store),'MUSIC_U');if(String(fields.sessionType).toLowerCase()!=='mobile'||!fields.deviceId||!fields.ursAppId||!musicU)return null;const random=secureHex(context,4),sessionId=random.slice(0,8)+'-'+random.slice(8,12)+'-4'+random.slice(13,16)+'-'+((parseInt(random[16],16)&3)|8).toString(16)+random.slice(17,20)+'-'+random.slice(20);return {...identity,key:historySessionKey(p),musicU,ursAppId:text(fields.ursAppId,1000),musicA:token(cookie(context,state.store),'MUSIC_A'),csrf:token(cookie(context,state.store),'__csrf'),device:{deviceId:text(fields.deviceId,8192),sDeviceId:text(fields.sDeviceId,8192),osVersion:text(device.osVersion,1000),model:text(device.model,1000),brand:text(device.brand,1000),processName:text(device.processName,1000),pid:integer(device.pid),buildId:text(device.buildId,1000)},name:text(p.title,1000),artist:text(p.artist,1000),durationMs:integer(p.durationMs,0,0,Number.MAX_SAFE_INTEGER),startedAtMs:integer(p.startedAtMs,0,1,Number.MAX_SAFE_INTEGER),sessionId};}
function mobileNcblRecord(snapshot,state){const p=state.params.parameters,start=state.params.action==='recordPlaybackStart',action=start?'_plv':'_pld',time=start?0:Math.floor(integer(p.playedDurationMs,p.timeSeconds?integer(p.timeSeconds)*1000:0,0,Number.MAX_SAFE_INTEGER)/1000),at=integer(start?p.startedAtMs:p.endedAtMs,Date.now(),0,Number.MAX_SAFE_INTEGER),fields={id:snapshot.songId,type:'song',source:snapshot.source,sourceId:snapshot.sourceId,startlogtime:Math.floor(snapshot.startedAtMs/1000),logtime:at,time,realtime:time,_sessid:snapshot.sessionId,_eventcode:action,_log_thoroughfare:'ua',abtest:'',buildType:MOBILE_PROFILE.packageType,currentProcessName:snapshot.device.processName,lca:1,pid:snapshot.device.pid};if(snapshot.name)fields.songName=snapshot.name;if(snapshot.artist)fields.artistName=snapshot.artist;if(snapshot.durationMs>0)fields.resource_time=Math.floor(snapshot.durationMs/1000);if(!start)fields.end=text(p.endReason||'playend',100);const serialized=JSON.stringify(fields).replace('"id":'+JSON.stringify(snapshot.songId),'"id":'+snapshot.songId);return Math.floor(at/1000)+'\u0001'+action+'\u0001'+serialized;}
function isMobileHistorySession(context,state){const fields={...object(context.config),...state.store};return String(fields.sessionType).toLowerCase()==='mobile';}
function snapshotHistory(context,state){return isMobileHistorySession(context,state)?mobileSnapshotHistory(context,state):pcSnapshotHistory(context,state);}
function historyMeta(snapshot){if(snapshot.platform==='pc')return pcNcblMeta(snapshot.pcCtx);return {MUSIC_U:snapshot.musicU,URS_APPID:snapshot.ursAppId,appver:MOBILE_PROFILE.appver,buildver:MOBILE_PROFILE.buildver};}
function ncblRecord(snapshot,state){return snapshot.platform==='pc'?pcNcblRecord(snapshot,state):mobileNcblRecord(snapshot,state);}
function beginHistory(context,state){const p=state.params.parameters,key=historySessionKey(p),sessions=historySessions(state),start=state.params.action==='recordPlaybackStart';let snapshot=start?snapshotHistory(context,state):sessions.find(value=>value.key===key);if(snapshot&&snapshot.musicU!==token(cookie(context,state.store),'MUSIC_U'))problem('CANCELLED');state.store.ncblSessions=JSON.stringify((start&&snapshot?sessions.filter(value=>value.key!==key).concat(snapshot):sessions.filter(value=>value.key!==key)).slice(-2));state.historyKey=key;state.historyNcbl={fileAccepted:false,skipped:!snapshot};if(!snapshot)return historyWeblog(context,state);state.historySnapshotKey=key;if(!start)state.store.ncblEnding=JSON.stringify(snapshot);const meta=historyMeta(snapshot);return hostEffect(context,state,'sdk.call',{name:'netease.history',arguments:{meta,recordBase64:base64Bytes(utf8Bytes(ncblRecord(snapshot,state)))}},'historyEncoded');}
function historySnapshot(state){const snapshots=historySessions(state),ending=parseJson(state.store.ncblEnding,null);return snapshots.find(value=>value.key===state.historySnapshotKey)||(ending?.key===state.historySnapshotKey?ending:null);}
function historyEncoded(context,state,result){const snapshot=historySnapshot(state);if(snapshot?.platform==='pc'&&snapshot.pcCtx)return historyPcEncoded(context,state,snapshot,result);return mobileHistoryEncoded(context,state,result);}
function mobileHistoryEncoded(context,state,result){
 const snapshot=historySnapshot(state);
 if(!snapshot||typeof result?.bodyBase64!=='string'){state.historyNcbl={fileAccepted:false};return historyWeblog(context,state);}
 const encoded=decodeBase64(result.bodyBase64);
 if(encoded.length>196608)problem('INVALID_RESPONSE');
 const random=secureHex(context,5),sequence=integer(state.store.ncblFileSequence,0,0,Number.MAX_SAFE_INTEGER);
 state.store.ncblFileSequence=String(sequence+1);
 const fileName='flush_ua_'+(10000+parseInt(random.slice(0,6),16)%90000)+'_'+sequence+'_'+(1+parseInt(random.slice(6,14),16));
 const boundary='MeiloXNCBL_'+secureHex(context,6);
 const head=utf8Bytes('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+fileName+'"\r\nContent-Type: multipart/form-data\r\n\r\n');
 const tail=utf8Bytes('\r\n--'+boundary+'--\r\n'),device=snapshot.device;
 const {os,appver,versioncode,buildver,channel,packageType}=MOBILE_PROFILE;
 let cookieHeader='MUSIC_U='+snapshot.musicU;
 if(snapshot.musicA)cookieHeader+='; MUSIC_A='+snapshot.musicA;
 if(snapshot.csrf)cookieHeader+='; __csrf='+snapshot.csrf;
 cookieHeader+='; URS_APPID='+snapshot.ursAppId+'; deviceId='+device.deviceId;
 if(device.sDeviceId)cookieHeader+='; sDeviceId='+device.sDeviceId;
 cookieHeader+=`; os=${os}; osver=${device.osVersion}; appver=${appver}; versioncode=${versioncode}; buildver=${buildver}; channel=${channel}; mobilename=${device.model.replace(/ /g,'+')}; brand=${device.brand}; packageType=${packageType}`;
 const headers={
  'Content-Type':'multipart/form-data; boundary='+boundary,
  'X-Music-U':snapshot.musicU,
  'X-DeviceId':device.deviceId,
  'X-Os':os,
  'X-Osver':device.osVersion,
  'X-Appver':appver,
  'X-Buildver':buildver,
  'User-Agent':mobileUserAgent(device.osVersion,device.model,device.buildId),
  Cookie:cookieHeader,
  Accept:'application/json'
 };
 if(device.sDeviceId)headers['X-SDeviceId']=device.sDeviceId;
 return {request:{url:NCBL_ENDPOINT,method:'POST',headers,body:base64Bytes(head.concat(encoded,tail)),bodyEncoding:'base64',responseEncoding:'utf8',errorResponse:true},state:{...state,step:'historyNcbl',historyFileName:fileName}};
}
function historyWeblog(context,state){const p=state.params.parameters,{songId,source,sourceId}=historySource(p),start=state.params.action==='recordPlaybackStart',body={id:songId,type:'song',sourceId,source,sourcetype:source,content:'id='+sourceId,startlogtime:Math.floor(integer(p.startedAtMs,0,0,Number.MAX_SAFE_INTEGER)/1000),logtime:integer(p.endedAtMs||p.startedAtMs,0,0,Number.MAX_SAFE_INTEGER)};if(String(state.store.sessionType||context.config?.sessionType).toLowerCase()!=='mobile'){body.mainsite='1';body.mainsiteWeb='1';}if(!start)Object.assign(body,{download:0,end:text(p.endReason||'playend'),time:integer(p.timeSeconds),wifi:0});const out=request('/api/feedback/weblog',{logs:JSON.stringify([{action:start?'startplay':'play',json:body}])},context,{...state,step:'historyWeblog'},'eapi',{host:API,headers:{'X-Netease-Eapi-Profile':'playback-history'}});if(out.request)out.request.errorResponse=true;return out;}
function respondHistory(response,state,context){return state.step==='historyPcNcbl'?respondPcNcblHistory(response,state,context):mobileRespondHistory(response,state,context);}
function mobileRespondHistory(response,state,context){if(state.step==='historyNcbl'){let body;try{if(typeof response.body==='string'&&response.body.length<=16384)body=parseJSON(response.body);}catch(_){}state.historyNcbl={fileAccepted:response.status>=200&&response.status<300&&Number(body?.code)===200&&array(body?.data?.successfiles).includes(state.historyFileName),httpStatus:integer(response.status),businessCode:body?.code==null?null:Number(body.code)};return historyWeblog(context,state);}let body;try{body=parseJSON(response.body);}catch(_){}const accepted=response.status>=200&&response.status<300,code=body?.code==null?null:Number(body.code);delete state.store.ncblEnding;return done({httpAccepted:accepted,httpStatus:integer(response.status),code,message:null,exceptionType:null,failureReason:accepted&&code===200?null:response.error||'UNAVAILABLE',endpoint:API+'/eapi/feedback/weblog',ncbl:state.historyNcbl},state,context);}
