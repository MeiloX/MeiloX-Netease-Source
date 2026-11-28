const ID='netease';
const PLUGIN_ID='org.meilox.source.netease';
const API='https://interface.music.163.com';
const EAPI='https://interface3.music.163.com';
const WEB='https://music.163.com';
const EDIT=['update','delete','addTracks','removeTracks','reorderTracks'];
const QUALITIES=['jymaster','dolby','sky','jyeffect','hires','lossless','exhigh','higher','standard'];
const CATEGORIES=['全部','华语','欧美','日语','韩语','粤语','流行','摇滚','民谣','电子','说唱','R&B/Soul','古典','ACG','影视原声','学习','工作','放松','夜晚','轻音乐','怀旧','治愈'];
function withDiagnostic(result,error){
 const diagnostic=error?.sourceDiagnostic;
 return diagnostic?{...result,diagnostic}:result;
}
function problem(code,reason,apiCode){
 const error=new Error(code);
 error.sourceCode=code;
 if(reason)error.sourceDiagnostic={reason,apiCode};
 throw error;
}
function array(value){return Array.isArray(value)?value:[];}
function object(value){return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}
function text(value,max=1000){return String(value==null?'':value).slice(0,max);}
function id(value){const valueText=text(value,32);if(!/^[1-9][0-9]{0,18}$/.test(valueText))problem('INVALID_RESPONSE');return valueText;}
function integer(value,fallback=0,min=0,max=2147483647){const n=Number(value);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:fallback;}
function limit(params){return integer(params.limit,30,1,100);}
function offset(params){if(params.cursor!=null&&!/^[0-9]{1,10}$/.test(String(params.cursor)))problem('INVALID_RESPONSE');return integer(params.cursor==null?params.offset:params.cursor,0);}
function has(object,key){return Object.prototype.hasOwnProperty.call(object,key);}
function newStore(context){return {...object(context.storage)};}
function token(cookie,key){const prefix=key+'=';for(const part of cookie.split(';')){const value=part.trim();if(value.startsWith(prefix))return value.slice(prefix.length);}return '';}
function cookie(context,store=context.storage){const configured=text(object(context.config).cookie,16000);const value=has(object(store),'cookie')?text(store.cookie,16000):configured;if(/[\r\n]/.test(value))problem('INVALID_RESPONSE');return value&&!/(^|;\s*)(?:MUSIC_U|MUSIC_A|__csrf|NMTID|os|deviceId)=/.test(value)?'MUSIC_U='+value:value;}
function authenticated(context,store=context.storage){const value=cookie(context,store);return !!token(value,'MUSIC_U');}
function accountRequired(context,store=context.storage){if(!authenticated(context,store))problem('AUTH_REQUIRED');}
function authKey(context,store=context.storage){const value=cookie(context,store);return token(value,'MUSIC_U');}
function knownUid(context){const uid=context.account?.userId;return typeof uid==='string'&&/^[1-9][0-9]{0,18}$/.test(uid)?uid:null;}
function mergeCookies(store,response,context){
 const cookies=new Map();for(const item of cookie(context,store).split(';')){const pair=item.trim();const n=pair.indexOf('=');if(n>0)cookies.set(pair.slice(0,n),pair.slice(n+1));}
 for(const line of array(response.setCookies)){if(typeof line!=='string'||/[\r\n]/.test(line))continue;const pair=line.split(';',1)[0],n=pair.indexOf('=');if(n>0){const key=pair.slice(0,n).trim(),value=pair.slice(n+1);if(/^[A-Za-z0-9_.-]{1,80}$/.test(key)){if(!value||/max-age=0\b/i.test(line))cookies.delete(key);else cookies.set(key,value);}}}
 if(array(response.setCookies).length)store.cookie=[...cookies].map(([key,value])=>key+'='+value).join('; ');
 return store;
}
function responseHeader(response,name){const value=Object.entries(object(response.headers)).find(([key])=>key.toLowerCase()===name.toLowerCase())?.[1];return typeof value==='string'?value:'';}
function freshCookie(response,name){let result=null;for(const line of array(response.setCookies)){if(typeof line!=='string'||/[\r\n]/.test(line))continue;const pair=line.split(';',1)[0],at=pair.indexOf('=');if(at>0&&pair.slice(0,at).trim().toLowerCase()===name.toLowerCase()){const value=pair.slice(at+1);result=value&&!/max-age=0\b/i.test(line)?value:null;}}return result;}
function commitMobileCookies(response,state,context){const musicU=freshCookie(response,'MUSIC_U'),csrf=freshCookie(response,'__csrf')||state.loginCsrf,musicA=freshCookie(response,'MUSIC_A');if(!musicU||!csrf)problem('AUTH_REQUIRED');const cookies=new Map();for(const part of cookie(context,state.store).split(';')){const pair=part.trim(),at=pair.indexOf('=');if(at>0&&!['MUSIC_U','MUSIC_A','__csrf'].includes(pair.slice(0,at)))cookies.set(pair.slice(0,at),pair.slice(at+1));}cookies.set('MUSIC_U',musicU);if(musicA)cookies.set('MUSIC_A',musicA);cookies.set('__csrf',csrf);state.store.cookie=[...cookies].map(([key,value])=>key+'='+value).join('; ');state.store.csrf=csrf;state.store.musicA=musicA||'';state.store.refreshToken=responseHeader(response,'x-refresh-token');}
/** Pending executions are independent; only expired plans may be reclaimed. */
function persistPlan(prefix,context,state,extra={},inline=context.readOnlyStorage===true){
 const store=state.store,now=Date.now();
 const sequence=inline?0:integer(store.pendingSequence,0,0,Number.MAX_SAFE_INTEGER),nonce=secureHex(context,3)+'_'+sequence,copy={...state,...extra,nonce,expiresAt:now+300000};delete copy.store;
 if(inline)return {nonce,inline:copy};
 for(const [key,value]of Object.entries(store)){if(!key.startsWith('pending:'))continue;let plan;try{plan=parseJSON(value);}catch(_){continue;}if(typeof plan.expiresAt==='number'&&plan.expiresAt<=now)delete store[key];}
 const key=prefix+nonce,serialized=JSON.stringify(copy);if(Object.keys(store).filter(key=>key.startsWith('pending:')).length>=16||utf8Bytes(JSON.stringify({...store,[key]:serialized})).length>60000)problem('UNAVAILABLE');if(has(store,key))problem('UNAVAILABLE');store.pendingSequence=String(sequence===Number.MAX_SAFE_INTEGER?0:sequence+1);store[key]=serialized;return {key,nonce};
}
function pendingPlanKey(prefix,nonce){
 return typeof nonce==='string'&&/^[a-f0-9]{32}_[0-9]{1,16}$/.test(nonce)?prefix+nonce:null;
}
function pendingKey(continuation,prefix){
 const key=pendingPlanKey(prefix,continuation?.state?.nonce);
 if(!key||key!==continuation?.state?.key)problem('INVALID_RESPONSE');
 return key;
}
function failedFeaturePlanStorage(context,params,nonce,expectedKey){
 if(context.readOnlyStorage===true||!params)return null;
 const key=pendingPlanKey(planKey(params.feature,params.action),nonce);
 if(!key||(expectedKey!==undefined&&key!==expectedKey))return null;
 const saved=parseJson(context.storage?.[key],null);
 if(!saved||saved.nonce!==nonce||saved.params?.feature!==params.feature||saved.params?.action!==params.action)return null;
 // Only remove the consumed plan. A failed operation may have staged unrelated storage changes.
 const storage=newStore(context);
 delete storage[key];
 return storage;
}
/** Immutable reads keep continuations in their host-owned invocation instead of durable storage. */
function continuationState(context,continuation,prefix,inline=context.readOnlyStorage===true){
 if(inline){const frame=object(continuation.state),state=object(frame.inline);if(!frame.inline||has(frame,'key')||!pendingPlanKey(prefix,frame.nonce)||state.nonce!==frame.nonce||has(state,'store')||!Number.isSafeInteger(state.expiresAt))problem('INVALID_RESPONSE');return {...state,store:newStore(context)};}
 const key=pendingKey(continuation,prefix);let state;try{state=parseJSON(String(context.storage?.[key]||''));}catch(_){problem('INVALID_RESPONSE');}state.store=newStore(context);delete state.store[key];return state;
}
function done(result,state,context){if(context.readOnlyStorage===true)return {result};const store=state&&state.store?state.store:newStore(context);return {result,storage:store};}
const MOBILE_PROFILE={
 os:'android',
 appver:'9.6.36',
 versioncode:'9006036',
 buildver:'261125145047',
 channel:'netease',
 packageType:'release'
};
const DESKTOP_PROFILE={os:'pc',osver:'Microsoft-Windows-10-Professional-build-22631-64bit',appver:'3.0.18.203152',channel:'netease',versioncode:'6006066',mobilename:'Mi+A3',buildver:'1768990079',packageType:'release',resolution:'2268x1080',ua:'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/3.0.18.203152'};
const DESKTOP_URS_APPID='F2219AE9D7828A7D73E2006D000C61031D196A37DB497E3885B8298504867886B6F0E44087D61EFC06BE92279CD6EEC6';
const DESKTOP_NMDI='Q1NKTQkBDAAMIEF4coQMHcb6TLA7AAAAciOiJ%2F%2FOO4VQ7m%2FLvLJ1pD9CIsJP5mfzI4SusB%2BaNScGLpThEYBcPxGzj0pL5hLdZ7LqB2UVULdYgc0%3D';
const DESKTOP_CSRF='40ab38f0a305fc4c7ff68e636bcf34aa';
const LEGACY_CHECK_TOKEN='9ca17ae2e6ffcda170e2e6ee8af14fbabdb988f225b3868eb2c15a879b9a83d274a790ac8ff54a97b889d5d42af0feaec3b92af58cff99c470a7eafd88f75e839a9ea7c14e909da883e83fb692a3abdb6b92adee9e';
function mobileUserAgent(osVersion,model,buildId){
 const {appver,buildver,versioncode}=MOBILE_PROFILE;
 return `NeteaseMusic/${appver}.${buildver}(${versioncode});Dalvik/2.1.0 (Linux; U; Android ${osVersion}; ${model} Build/${buildId})`;
}
function mobileProfile(context){
 const device=object(context.device),osver=text(device.osVersion||'Android',1000),model=text(device.model||'Android',1000),buildId=text(device.buildId||'',1000);
 return {...MOBILE_PROFILE,osver,mobilename:model.replace(/ /g,'+'),resolution:text(device.resolution||'2268x1080',100),ua:mobileUserAgent(osver,model,buildId)};
}
function wireIdentity(context,store){
 let value;try{value=JSON.parse(store.wireIdentity||'null');}catch(_){}
 if(!value||typeof value.nuid!=='string'){
  const readOnly=context.readOnlyStorage===true,installation=text(context.device?.installationId,256);if(readOnly&&!installation)problem('UNSUPPORTED');
  const random=readOnly?md5(PLUGIN_ID+':csrf:'+installation):secureHex(context,7),nuid=readOnly?md5(PLUGIN_ID+':nuid:'+installation):secureHex(context,6);
  value={nuid,nmtid:random.slice(0,16),csrf:random,wnmcid:[...random.slice(0,6)].map(value=>String.fromCharCode(97+parseInt(value,16))).join('')+'.'+Date.now()+'.01.0',ip:'116.25.'+(1+parseInt(random.slice(0,2),16)%253)+'.'+(1+parseInt(random.slice(2,4),16)%253)};store.wireIdentity=JSON.stringify(value);
 }
 return value;
}
function wirePayload(payload,mode,numericFields){
 if(numericFields==null)return JSON.stringify(payload);
 if(mode!=='eapi'||!Array.isArray(numericFields)||numericFields.length>2||new Set(numericFields).size!==numericFields.length)problem('INVALID_RESPONSE');
 for(const key of numericFields){const value=payload[key];if(!['playlistId','songId'].includes(key)||typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value)||value.length===19&&value>'9223372036854775807')problem('INVALID_RESPONSE');}
 return '{'+Object.entries(payload).map(([key,value])=>JSON.stringify(key)+':'+(numericFields.includes(key)?value:JSON.stringify(value))).join(',')+'}';
}
function wireRequest(path,body,context,store,mode,extra){
 if(!['api','weapi','eapi'].includes(mode)||!/^\/(?:api|weapi|eapi)\//.test(path))problem('INVALID_RESPONSE');
 const hint={...object(extra.headers)},fields={...object(context.config),...store},identity=wireIdentity(context,store),sourceCookie=has(hint,'Cookie')?String(hint.Cookie):cookie(context,store),mobile=String(fields.sessionType).toLowerCase()==='mobile',withoutAccount=hint['X-Netease-Without-Account']==='true';
 const signingPath=path.split('?',1)[0].replace(/^\/(?:weapi|eapi)\//,'/api/'),android=mode==='eapi'&&(mobile||hint['X-Netease-Eapi-Profile']==='android'||['/login/qrcode/server/login','/login/cellphone','/middle/device-info/get','/bsr/sk/get'].some(suffix=>signingPath.endsWith(suffix))),history=mode==='eapi'&&hint['X-Netease-Eapi-Profile']==='playback-history',profile=mode==='eapi'&&!android?DESKTOP_PROFILE:mobileProfile(context);
 const deviceId=text(fields.deviceId||context.device?.installationId||('source-'+identity.nuid),8192),sDeviceId=text(fields.sDeviceId,8192),musicU=withoutAccount?'':token(sourceCookie,'MUSIC_U'),musicA=withoutAccount||!mobile?'':token(sourceCookie,'MUSIC_A')||text(fields.musicA,16000),csrf=android?(withoutAccount||!mobile?identity.csrf:token(sourceCookie,'__csrf')||text(fields.csrf)||identity.csrf):DESKTOP_CSRF,requiresCheck=hint['X-Netease-Check-Token']==='true'||has(body,'checkToken'),antiCheat=text(hint['X-Netease-Anti-Cheat-Token']||body.checkToken||LEGACY_CHECK_TOKEN,16000),requestId=Date.now()+'_'+String(parseInt(secureHex(context,5).slice(0,4),16)%1000).padStart(4,'0');
 const header={osver:profile.osver,deviceId,os:hint['X-Netease-Cookie-OS']||profile.os,appver:profile.appver,versioncode:profile.versioncode,mobilename:profile.mobilename,buildver:profile.buildver,resolution:profile.resolution,__csrf:csrf,channel:profile.channel,requestId,...(musicU?{MUSIC_U:musicU}:{}),...(musicA?{MUSIC_A:musicA}:{})};
 const cookies={};for(const part of sourceCookie.split(';')){const pair=part.trim(),at=pair.indexOf('=');if(at>0)cookies[pair.slice(0,at)]=pair.slice(at+1);}Object.assign(cookies,{os:header.os,appver:profile.appver,osver:profile.osver,channel:profile.channel,versioncode:profile.versioncode,mobilename:profile.mobilename,buildver:profile.buildver,resolution:profile.resolution,deviceId,...(sDeviceId?{sDeviceId}:{}),brand:text(context.device?.brand||'Android'),packageType:profile.packageType,ntes_kaola_ad:'1',_ntes_nuid:identity.nuid,WNMCID:identity.wnmcid,WEVNSM:'1.0.0',__csrf:csrf});
 if(android){const ursAppId=hint['X-Netease-URS-App-Id']||fields.ursAppId;if(ursAppId)cookies.URS_APPID=String(ursAppId);cookies.EVNSM='1.0.0';for(const key of ['NMCID','NMDI','NMTID'])if(hint['X-Netease-'+key])cookies[key]=hint['X-Netease-'+key];}else Object.assign(cookies,{URS_APPID:DESKTOP_URS_APPID,NMDI:DESKTOP_NMDI,NMTID:identity.nmtid});
 if(musicU)cookies.MUSIC_U=musicU;else delete cookies.MUSIC_U;if(musicA)cookies.MUSIC_A=musicA;else delete cookies.MUSIC_A;
 const eapiHeader={...header,...(requiresCheck&&!android?{'X-antiCheatToken':antiCheat}:{})},headerCookie=mode==='eapi'&&((history||signingPath.endsWith('/feedback/weblog'))?!android:['/api/playlist/subscribe','/api/playlist/unsubscribe'].includes(signingPath));
 const headers=Object.fromEntries(Object.entries(hint).filter(([key])=>!/^X-Netease-/i.test(key)&&!['Cookie','Content-Type'].includes(key)));headers['Content-Type']='application/json';headers.Cookie=headerCookie?Object.keys(eapiHeader).sort().map(key=>encodeURIComponent(key)+'='+encodeURIComponent(eapiHeader[key])).join('; '):Object.entries(cookies).map(([key,value])=>key+'='+value).join('; ');headers['User-Agent']=hint['X-Netease-User-Agent']||(mode==='weapi'?'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0':profile.ua);
 if(mode==='weapi')headers.Referer='https://music.163.com';if(history){headers.Accept='*/*';delete headers.Referer;delete headers['X-Real-IP'];delete headers['X-Forwarded-For'];}
 if(android){if(hint['X-Netease-Login-Chain-Id'])headers['x-login-chain-id']=hint['X-Netease-Login-Chain-Id'];if(requiresCheck)headers['X-antiCheatToken']=antiCheat;Object.assign(headers,{'x-appver':profile.appver,'x-buildver':profile.buildver,'x-deviceId':deviceId,'x-os':profile.os,'x-osver':profile.osver,'x-mam-custommark':'okhttp','X-Client-Enc-State':'ENCRYPTED','x-channel':profile.channel,'x-mobilename':profile.mobilename.replace(/\+/g,' '),...(sDeviceId?{'x-sDeviceId':sDeviceId}:{}),...(musicU?{'x-music-u':musicU}:{})});}else if(!history){headers['X-Real-IP']=identity.ip;headers['X-Forwarded-For']=identity.ip;}
 const payload={...body};if(mode==='eapi')Object.assign(payload,{header:android?'{}':eapiHeader,e_r:false},object(extra.eapiEnvelope));
 const sdkConfig={mode,...(mode==='eapi'?{signingPath}:{}),...(mode==='weapi'?{weapiKey:secureHex(context,4).match(/../g).map(value=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[parseInt(value,16)%62]).join('')}:{})};if(hint['X-Netease-Yd-Device-Token'])sdkConfig.formFields=JSON.stringify({ydDeviceToken:String(hint['X-Netease-Yd-Device-Token'])});
 const wirePath=mode==='eapi'?path.replace(/^\/api\//,'/eapi/'):mode==='weapi'?path.replace(/^\/api\//,'/weapi/'):path;
 return {sdk:'netease.transport',sdkConfig,url:(extra.host||(mode==='weapi'?WEB:mode==='eapi'?EAPI:API))+wirePath,method:'POST',headers,body:wirePayload(payload,mode,extra.eapiNumericFields),responseEncoding:'utf8',...(extra.errorResponse===true?{errorResponse:true}:{})};
}
function request(path,body,context,state={},mode='api',extra={}){
 if((state.coreOperation||state.featureBound)&&integer(state.segmentRequests)>=4){const pending={path,body,mode,extra};if(state.coreOperation)return coreContinuation(context,state,pending);return hostEffect(context,{...state,nextRequest:pending},'source.continue',{},'requestContinue');}
 const store=state.store||newStore(context);
 const frame=wireRequest(path,object(body),context,store,mode,extra);return {request:frame,state:{...state,store,...(state.step==='mobileFinal'?{loginCsrf:token(frame.headers.Cookie,'__csrf')}:{}) ,...((state.coreOperation||state.featureBound)?{segmentRequests:integer(state.segmentRequests)+1}:{})}};
}
/** Preserve identifiers beyond IEEE-754 integer precision before parsing remote JSON. */
function parseJSON(serialized){
 // Retain original ranges instead of one cons-string allocation per response character.
 const chunks=[],numberPattern=/-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;let copied=0;
 for(let i=0;i<serialized.length;){const ch=serialized[i];
  if(ch==='"'){let next=i+1;while(true){const quote=serialized.indexOf('"',next);if(quote<0){i=serialized.length;break;}let slash=quote;while(slash>0&&serialized[slash-1]==='\\')slash--;next=quote+1;if((quote-slash)%2===0){i=next;break;}}continue;}
  if(ch==='-'||ch>='0'&&ch<='9'){numberPattern.lastIndex=i;const match=numberPattern.exec(serialized);if(match){const number=match[0];if(/^-?[0-9]+$/.test(number)&&!Number.isSafeInteger(Number(number))){chunks.push(serialized.slice(copied,i),JSON.stringify(number));copied=i+number.length;}i+=number.length;continue;}}
  i++;
 }
 if(!chunks.length)return JSON.parse(serialized);
 chunks.push(serialized.slice(copied));return JSON.parse(chunks.join(''));
}
function parseResponseEnvelope(response){
 if(integer(response.status,0,0,599)<200||integer(response.status,0,0,599)>=300)problem(response.status===401||response.status===403?'AUTH_EXPIRED':'NETWORK');
 let body;try{body=typeof response.body==='string'?parseJSON(response.body):response.body;}catch(_){problem('INVALID_RESPONSE','invalid-json');}
 if(!body||typeof body!=='object'||Array.isArray(body))problem('INVALID_RESPONSE','invalid-envelope');
 if(body.code==null||!Number.isInteger(Number(body.code)))problem('INVALID_RESPONSE',body.code==null?'missing-api-code':'invalid-api-code');
 return body;
}
function requireResponseCode(code,allow){
 if((code<200||code>=300)&&!allow.includes(code))problem(code===301||code===401||code===403?'AUTH_EXPIRED':code===404?'NOT_FOUND':'UNAVAILABLE','api-error',code);
}
function parseResponse(response,state,context,allow=[]){
 mergeCookies(state.store,response,context);
 const body=parseResponseEnvelope(response);
 requireResponseCode(Number(body.code),allow);
 return body;
}
function page(items,params,total,more){const start=offset(params),size=limit(params);const values=items.slice(0,size);const next=start+values.length;const hasMore=!!more&&values.length>0||Number.isFinite(total)&&next<total&&values.length>0;return {items:values,hasMore,nextCursor:hasMore?String(next):null};}
function resourceArtwork(resourceId){const value=String(resourceId||'');if(!/^[1-9][0-9]{0,19}$/.test(value))return '';const key='3go8&$8*3*3h0k(2)2',xor=[...value].map((char,index)=>String.fromCharCode(char.charCodeAt(0)^key.charCodeAt(index%key.length))).join(''),hash=md5(xor),bytes=hash.match(/../g).map(value=>parseInt(value,16)),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';let encoded='';for(let i=0;i<bytes.length;i+=3){const bits=(bytes[i]<<16)|((bytes[i+1]||0)<<8)|(bytes[i+2]||0);encoded+=alphabet[bits>>>18&63]+alphabet[bits>>>12&63]+(i+1<bytes.length?alphabet[bits>>>6&63]:'=')+(i+2<bytes.length?alphabet[bits&63]:'=');}const last=Number(value.at(-1)),domain=last<2.5?1:last<5?2:last<7.5?3:4;return 'https://p'+domain+'.music.126.net/'+encoded+'/'+value+'.jpg';}
function artistData(value,detail={}){const strings=values=>[...new Set(array(values).filter(v=>typeof v==='string'&&v.trim()).slice(0,50))],aliases=strings(value.alias||value.alia),translatedNames=strings(value.transNames);return {artistId:id(value.id||value.artistId),name:text(value.name||value.nickname),artworkUrl:artwork(value.img1v1Url||value.picUrl||value.avatar||value.cover)||resourceArtwork(value.img1v1||value.picId||value.pic),description:text(value.briefDesc||value.description,10000),alternateNames:[...new Set([...aliases,...translatedNames])].slice(0,20),aliases,translatedNames,identities:strings([...array(value.identifyTag),...array(value.identities)]),expertise:array(detail.secondaryExpertIdentiy).filter(v=>typeof v.expertIdentiyName==='string'&&v.expertIdentiyName.trim()).map(v=>({name:text(v.expertIdentiyName,1000),...(v.expertIdentiyCount!=null?{count:integer(v.expertIdentiyCount)}:{})})),...(value.musicSize!=null?{trackCount:integer(value.musicSize)}:{}),...(value.albumSize!=null?{albumCount:integer(value.albumSize)}:{}),...(value.mvSize!=null?{musicVideoCount:integer(value.mvSize)}:{})};}
function artwork(url){const value=text(url,8192);if(!value)return '';return value.startsWith('http://')?value.replace(/^http:/,'https:'):value.startsWith('https://')?value:'';}
function artistNames(value){return array(value).filter(x=>x&&text(x.name)).slice(0,50).map(x=>({name:text(x.name),...(identifier(x.id)?{artistId:identifier(x.id)}:{})}));}
function privilegeMap(privileges){return new Map(array(privileges).filter(value=>value&&value.id!=null).map(value=>[String(value.id),value]));}
function directlyPlayable(privilege,songId){const p=object(privilege);if(p.id!=null&&songId!=null&&String(p.id)!==String(songId))return false;if(p.cs===true)return true;const st=Number(p.st),pl=Number(p.pl);return typeof p.st!=='boolean'&&p.st!==''&&Number.isFinite(st)&&st>=0&&typeof p.pl!=='boolean'&&p.pl!==''&&Number.isFinite(pl)&&pl>0&&p.plLevel!=='none';}
function hasAlternate(song,privilege){if(song?.noCopyrightRcmd?.type!==2)return false;const songId=song.id??song.songId;return !directlyPlayable(privilege&&typeof privilege==='object'?privilege:song.privilege,songId);}
function trackData(song,privilege){const album=object(song.al||song.album);return {trackId:id(song.id||song.songId),title:text(song.name||song.title),artists:artistNames(song.ar||song.artists),album:{title:text(album.name||album.title),...(identifier(album.id)?{albumId:identifier(album.id)}:{})},durationMs:integer(song.dt||song.duration||song.durationMs),artworkUrl:artwork(album.picUrl||song.picUrl||song.coverUrl)||resourceArtwork(album.pic_str||album.picId_str||album.picId||album.pic||song.pic_str||song.picId_str||song.picId),...(song.isrc?{isrc:text(song.isrc,100)}:{}),...(hasAlternate(song,privilege)?{hasAlternateVersion:true}:{})};}
function albumData(album){return {albumId:id(album.id),title:text(album.name),artists:artistNames(Array.isArray(album.artists)?album.artists:Array.isArray(album.artist)?album.artist:[album.artist]),trackCount:integer(album.size||album.songCount),artworkUrl:artwork(album.picUrl||album.blurPicUrl)||resourceArtwork(album.pic_str||album.picId_str||album.picId||album.pic),description:text(album.description||album.briefDesc,10000),...(Number(album.publishTime)>0?{publishedAtMs:integer(album.publishTime,0,0,Number.MAX_SAFE_INTEGER)}:{})};}
function playlistData(playlist,uid){const own=uid&&String(object(playlist.creator).userId)===uid,playCount=nonnegative(playlist.playCount);return {playlistId:id(playlist.id),title:text(playlist.name),creatorName:text(object(playlist.creator).nickname),subtitle:text(playlist.copywriter),trackCount:integer(playlist.trackCount||playlist.trackIds&&playlist.trackIds.length),artworkUrl:artwork(playlist.coverImgUrl||playlist.picUrl),description:text(playlist.description,10000),editableActions:own&&integer(playlist.specialType)!==5?EDIT:[],...(playCount!=null?{playCount}:{})};}
function item(type,value){return {type,[type]:value};}
function requireTitle(value){const result=text(value,101).trim();if(!result||result.length>100)problem('INVALID_RESPONSE');return result;}
function description(value){if(value!=null&&String(value).length>1000)problem('INVALID_RESPONSE');return value==null?null:String(value);}
function ids(values){if(!Array.isArray(values)||values.length>1000)problem('INVALID_RESPONSE');return values.map(id);}
function ownPlaylist(playlist,uid){return uid&&String(object(playlist.creator).userId)===uid&&integer(playlist.specialType)!==5;}
function scrub(value){if(Array.isArray(value))return value.slice(0,1000).map(scrub);if(value&&typeof value==='object'){const result={};for(const [key,entry]of Object.entries(value)){if(/cookie|password|checktoken|refreshtoken|accesstoken|tokenjsonstr|authorization|^token$|^csrf$|MUSIC_U|MUSIC_A/i.test(key))continue;result[key]=scrub(entry);}return result;}return typeof value==='string'?value.slice(0,20000):value;}
function parseAccount(body,state,context){const profile=object(body.profile||object(body.data).profile),account=object(body.account||object(body.data).account),uid=profile.userId||account.id;if(!uid||!authenticated(context,state.store))problem('AUTH_REQUIRED');state.uid=id(uid);state.account={userId:state.uid,nickname:text(profile.nickname||account.userName),avatarUrl:artwork(profile.avatarUrl)};return state.account;}
function sessionAccount(context,params,continuation,state={}){accountRequired(context,state.store);const uid=continuation!=='account.get'?knownUid(context):null;if(uid)return afterAccount(continuation,params,context,{...state,params,uid});return request('/api/w/nuser/account/get',{},context,{...state,step:'account',continuation,params},'eapi');}
