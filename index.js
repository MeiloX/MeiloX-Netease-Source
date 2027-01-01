/* MeiloX NetEase source. GPL-3.0-only; see LICENSE and NOTICE. */
(function(){'use strict';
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
function token(cookie,key){const prefix=key+'=';for(const part of cookie.split(';')){const value=part.trim();if(value.startsWith(prefix))return value.slice(prefix.length);}return '';}
function cookieText(raw){
 const value=text(raw,16000);
 if(/[\r\n]/.test(value))problem('INVALID_RESPONSE');
 return value.trim();
}
function looksLikeCookieHeader(value){
 return value.includes(';')||/^(?:MUSIC_U|MUSIC_A|__csrf|URS_APPID|NMCID|NMDI|NMTID|os|deviceId|sDeviceId)=/.test(value);
}
function normalizeCookie(raw){
 const value=cookieText(raw);
 return value&&!looksLikeCookieHeader(value)?'MUSIC_U='+value:value;
}
function cookie(context,store=context.storage){
 store=object(store);
 if(!has(store,'cookie'))return store.credentialOwner===''?'':normalizeCookie(object(context.config).cookie);
 const value=cookieText(store.cookie);
 if(!value)return '';
 if(has(store,'credentialOwner')){
  // Host configuration may bind a manually entered bare token. Plugin writes are cookie headers.
  if(store.credentialOwner===value&&!looksLikeCookieHeader(value))return 'MUSIC_U='+value;
  if(store.credentialOwner===''&&token(value,'MUSIC_U')){
   const cookies=cookieMap(value);cookies.set('MUSIC_U','');return cookieString(cookies);
  }
  return value;
 }
 // A single unknown name/value pair may be a legacy Set-Cookie. Base64 padding is part of a bare token.
 if(/^[A-Za-z0-9_.-]+=.*[^=]/.test(value)&&value!==object(context.config).cookie)return value;
 return normalizeCookie(value);
}
function cookieMap(header){
 const values=new Map();
 for(const part of header.split(';')){const pair=part.trim(),at=pair.indexOf('=');if(at>0&&!values.has(pair.slice(0,at)))values.set(pair.slice(0,at),pair.slice(at+1));}
 return values;
}
function cookieString(values){return [...values].map(([key,value])=>key+'='+value).join('; ');}
function clearAccountFields(store){
 for(const key of ['musicA','csrf','refreshToken','credentialAccountId','userId','profile','accountKey','pcQrKey','phoneBindingFlow','ursLoginToken','ursUpSmsChallenge','pendingPhoneReuse','ncblEnding'])delete store[key];
 // An ending event for a retired session must fail without replaying its saved cookies.
 if(store.ncblSessions)store.ncblSessions=JSON.stringify(array(parseJson(store.ncblSessions,[])).filter(entry=>typeof entry?.key==='string').map(({key})=>({key})));
 for(const key of Object.keys(store))if(key.startsWith('pending:'))delete store[key];
}
function newStore(context){
 const store={...object(context.storage)},header=cookie(context,store),owner=token(header,'MUSIC_U');
 if(context.readOnlyStorage!==true){
  // Earlier versions kept these continuations, including SMS codes, in storage.
  for(const key of Object.keys(store)){
   if(!key.startsWith('pending:login:'))continue;
   for(const action of MOBILE_LOGIN_ACTIONS)if(key.startsWith(planKey('login',action)))delete store[key];
  }
 }
 if(store.credentialOwner===owner){
  if(!owner&&has(store,'cookie'))store.cookie=header;
  return store;
 }
 // Legacy QR responses merged cookies across accounts. Only trust auxiliaries supplied
 // together in an explicit configuration header, never unbound fields from legacy storage.
 if(!owner&&!has(store,'credentialOwner')&&!has(store,'cookie')){
  for(const key of ['musicA','csrf','refreshToken','credentialAccountId','userId','profile','accountKey'])delete store[key];
  return store;
 }
 let configHeader='';
 try{configHeader=normalizeCookie(object(context.config).cookie);}catch(_){}
 const sameConfig=!!owner&&token(configHeader,'MUSIC_U')===owner;
 for(const [key,name] of [['deviceId','deviceId'],['sDeviceId','sDeviceId'],['ursAppId','URS_APPID']]){
  const value=token(header,name);
  if(value&&!store[key]&&!context.config?.[key])store[key]=value;
 }
 clearAccountFields(store);
 if(has(store,'cookie')){
  if(!store.sessionType)store.sessionType=sameConfig?text(context.config?.sessionType)||'Web':'Web';
  const current=cookieMap(sameConfig?configHeader:(owner?'MUSIC_U='+owner:''));
  const nmtid=token(header,'NMTID');
  if(owner&&!has(store,'credentialOwner')&&String(store.sessionType).toLowerCase()==='mobile'&&nmtid&&!current.has('NMTID'))current.set('NMTID',nmtid);
  store.cookie=cookieString(current);
 }
 store.credentialOwner=owner;
 return store;
}
function installWebCookie(context,store,value){
 const supplied=cookieMap(normalizeCookie(value)),owner=supplied.get('MUSIC_U');
 if(!owner)problem('AUTH_REQUIRED');
 if(owner!==authKey(context,store))clearAccountFields(store);
 // The identity check itself may reach a different account, even when MUSIC_U is unchanged.
 store.cookie=cookieString(supplied);
 store.credentialOwner=owner;
 store.sessionType='Web';
}
function commitWebCookies(response,state,context,uid){
 const store=state.store,prior=newStore(context),owner=authKey(context,store);
 const same=prior.credentialOwner===owner&&authKey(context,prior)===owner&&prior.credentialAccountId===uid;
 const cookies=same?cookieMap(cookie(context,prior)):new Map();
 for(const [key,value] of cookieMap(store.cookie))cookies.set(key,value);
 if(!same)clearAccountFields(store);
 store.cookie=cookieString(cookies);
 if(has(store,'musicA'))store.musicA=cookies.get('MUSIC_A')||'';
 if(has(store,'csrf'))store.csrf=cookies.get('__csrf')||'';
 store.credentialAccountId=uid;
 mergeCookies(store,response,context,uid);
}
function authenticated(context,store=context.storage){const value=cookie(context,store);return !!token(value,'MUSIC_U');}
function accountRequired(context,store=context.storage){if(!authenticated(context,store))problem('AUTH_REQUIRED');}
function authKey(context,store=context.storage){const value=cookie(context,store);return token(value,'MUSIC_U');}
function knownUid(context){const uid=context.account?.userId;return typeof uid==='string'&&/^[1-9][0-9]{0,18}$/.test(uid)?uid:null;}
function responseCookies(response){
 const updates=new Map();
 for(const line of array(response.setCookies)){
  if(typeof line!=='string'||/[\r\n]/.test(line))continue;
  const [pair,...attributes]=line.split(';'),at=pair.indexOf('=');
  if(at<=0)continue;
  const key=pair.slice(0,at).trim(),value=pair.slice(at+1);
  if(!/^[A-Za-z0-9_.-]{1,80}$/.test(key))continue;
  let age,expires;
  for(const attribute of attributes){
   const split=attribute.indexOf('=');
   if(split<0)continue;
   const name=attribute.slice(0,split).trim().toLowerCase(),parameter=attribute.slice(split+1).trim();
   if(name==='max-age'&&/^-?\d+$/.test(parameter))age=Number(parameter);
   else if(name==='expires')expires=Date.parse(parameter);
  }
  const expired=age===undefined?expires<=Date.now():age<=0;
  updates.set(key,expired?'':value);
 }
 return updates;
}
function mergeCookies(store,response,context,verifiedUid){
 const updates=responseCookies(response);
 const changedUid=!!verifiedUid&&!!store.credentialAccountId&&store.credentialAccountId!==verifiedUid;
 if(!updates.size&&!changedUid)return store;
 const previous=authKey(context,store);
 const next=updates.has('MUSIC_U')?updates.get('MUSIC_U'):previous;
 const renewed=!!previous&&!!next&&store.credentialOwner===previous&&!!verifiedUid&&store.credentialAccountId===verifiedUid;
 const sameOwner=!changedUid&&(next===previous||renewed);
 if(!sameOwner)clearAccountFields(store);
 const cookies=sameOwner?cookieMap(cookie(context,store)):new Map(next?[['MUSIC_U',next]]:[]);
 for(const [key,value] of updates){if(value)cookies.set(key,value);else cookies.delete(key);}
 if(!next&&cookies.size)cookies.set('MUSIC_U','');
 store.cookie=cookieString(cookies);
 store.credentialOwner=next;
 if(updates.has('__csrf'))store.csrf=updates.get('__csrf');
 if(updates.has('MUSIC_A'))store.musicA=updates.get('MUSIC_A');
 return store;
}
function responseHeader(response,name){const value=Object.entries(object(response.headers)).find(([key])=>key.toLowerCase()===name.toLowerCase())?.[1];return typeof value==='string'?value:'';}
function commitMobileCookies(response,state,context,uid){
 const updates=responseCookies(response),musicU=updates.get('MUSIC_U'),musicA=updates.get('MUSIC_A');
 const csrf=updates.has('__csrf')?updates.get('__csrf'):state.loginCsrf;
 if(!musicU||!csrf)problem('AUTH_REQUIRED');
 const store=state.store;
 if(!uid||store.credentialAccountId!==uid||authKey(context,store)!==musicU)clearAccountFields(store);
 const cookies=new Map([['MUSIC_U',musicU]]);
 if(musicA)cookies.set('MUSIC_A',musicA);
 cookies.set('__csrf',csrf);
 store.cookie=cookieString(cookies);store.credentialOwner=musicU;
 store.csrf=csrf;store.musicA=musicA||'';store.refreshToken=responseHeader(response,'x-refresh-token');
}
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
 const key=pendingKey(continuation,prefix),store=newStore(context);let state;try{state=parseJSON(String(store[key]||''));}catch(_){problem('INVALID_RESPONSE');}state.store=store;delete state.store[key];return state;
}
function done(result,state,context){
 if(context.readOnlyStorage===true)return {result};
 const store=state?.store||newStore(context);
 if(Object.keys(store).every(key=>key==='wireIdentity'||key==='credentialOwner'))delete store.credentialOwner;
 return {result,storage:store};
}
const MOBILE_PROFILE={
 os:'android',
 appver:'9.6.43',
 versioncode:'9006043',
 buildver:'261210174633',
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
 const signingPath=path.split('?',1)[0].replace(/^\/(?:weapi|eapi)\//,'/api/'),android=mode==='eapi'&&(mobile||hint['X-Netease-Eapi-Profile']==='android'||['/login/qrcode/server/login','/login/cellphone','/login/cellphone/twice/used/user/get','/login/cellphone/twice/used/confirm','/middle/device-info/get','/bsr/sk/get'].some(suffix=>signingPath.endsWith(suffix))),history=mode==='eapi'&&hint['X-Netease-Eapi-Profile']==='playback-history',profile=mode==='eapi'&&!android?DESKTOP_PROFILE:mobileProfile(context);
 const deviceId=text(fields.deviceId||context.device?.installationId||('source-'+identity.nuid),8192),sDeviceId=text(fields.sDeviceId,8192),musicU=withoutAccount?'':token(sourceCookie,'MUSIC_U'),musicTu=withoutAccount?'':token(sourceCookie,'MUSIC_TU'),musicA=withoutAccount||(!mobile&&!musicTu)?'':token(sourceCookie,'MUSIC_A'),csrf=android?(withoutAccount||(!mobile&&!musicTu)?identity.csrf:token(sourceCookie,'__csrf')||identity.csrf):DESKTOP_CSRF,requiresCheck=hint['X-Netease-Check-Token']==='true'||has(body,'checkToken'),antiCheat=text(hint['X-Netease-Anti-Cheat-Token']||body.checkToken||LEGACY_CHECK_TOKEN,16000),requestId=Date.now()+'_'+String(parseInt(secureHex(context,5).slice(0,4),16)%1000).padStart(4,'0');
 const header={osver:profile.osver,deviceId,os:hint['X-Netease-Cookie-OS']||profile.os,appver:profile.appver,versioncode:profile.versioncode,mobilename:profile.mobilename,buildver:profile.buildver,resolution:profile.resolution,__csrf:csrf,channel:profile.channel,requestId,...(musicU?{MUSIC_U:musicU}:{}),...(musicA?{MUSIC_A:musicA}:{})};
 const cookies={};for(const part of sourceCookie.split(';')){const pair=part.trim(),at=pair.indexOf('=');if(at>0)cookies[pair.slice(0,at)]=pair.slice(at+1);}Object.assign(cookies,{os:header.os,appver:profile.appver,osver:profile.osver,channel:profile.channel,versioncode:profile.versioncode,mobilename:profile.mobilename,buildver:profile.buildver,resolution:profile.resolution,deviceId,...(sDeviceId?{sDeviceId}:{}),brand:text(context.device?.brand||'Android'),packageType:profile.packageType,ntes_kaola_ad:'1',_ntes_nuid:identity.nuid,WNMCID:identity.wnmcid,WEVNSM:'1.0.0',__csrf:csrf});
 if(android){const ursAppId=hint['X-Netease-URS-App-Id']||fields.ursAppId;if(ursAppId)cookies.URS_APPID=String(ursAppId);cookies.EVNSM='1.0.0';for(const key of ['NMCID','NMDI','NMTID'])if(hint['X-Netease-'+key])cookies[key]=hint['X-Netease-'+key];}else Object.assign(cookies,{URS_APPID:DESKTOP_URS_APPID,NMDI:DESKTOP_NMDI,NMTID:identity.nmtid});
 if(musicU)cookies.MUSIC_U=musicU;else delete cookies.MUSIC_U;if(musicTu)cookies.MUSIC_TU=musicTu;else delete cookies.MUSIC_TU;if(musicA)cookies.MUSIC_A=musicA;else delete cookies.MUSIC_A;
 const eapiHeader={...header,...(requiresCheck&&!android?{'X-antiCheatToken':antiCheat}:{})},headerCookie=mode==='eapi'&&((history||signingPath.endsWith('/feedback/weblog'))?!android:['/api/playlist/subscribe','/api/playlist/unsubscribe'].includes(signingPath));
 const headers=Object.fromEntries(Object.entries(hint).filter(([key])=>!/^X-Netease-/i.test(key)&&!['Cookie','Content-Type'].includes(key)));headers['Content-Type']='application/json';headers.Cookie=headerCookie?Object.keys(eapiHeader).sort().map(key=>encodeURIComponent(key)+'='+encodeURIComponent(eapiHeader[key])).join('; '):Object.entries(cookies).map(([key,value])=>key+'='+value).join('; ');headers['User-Agent']=hint['X-Netease-User-Agent']||(mode==='weapi'?'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0':profile.ua);
 if(mode==='weapi')headers.Referer='https://music.163.com';if(history){headers.Accept='*/*';delete headers.Referer;delete headers['X-Real-IP'];delete headers['X-Forwarded-For'];}
 if(android){if(hint['X-Netease-Login-Chain-Id'])headers['x-login-chain-id']=hint['X-Netease-Login-Chain-Id'];if(requiresCheck)headers['X-antiCheatToken']=antiCheat;Object.assign(headers,{'x-appver':profile.appver,'x-buildver':profile.buildver,'x-deviceId':deviceId,'x-os':profile.os,'x-osver':profile.osver,'x-mam-custommark':'okhttp','X-Client-Enc-State':'ENCRYPTED','x-channel':profile.channel,'x-mobilename':profile.mobilename.replace(/\+/g,' '),...(sDeviceId?{'x-sDeviceId':sDeviceId}:{}),...(musicU?{'x-music-u':musicU}:{}),...(musicTu?{'x-music-tu':musicTu}:{})});}else if(!history){headers['X-Real-IP']=identity.ip;headers['X-Forwarded-For']=identity.ip;}
 const payload={...body};if(mode==='eapi')Object.assign(payload,{header:android?'{}':eapiHeader,e_r:false},object(extra.eapiEnvelope));
 const sdkConfig={mode,...(mode==='eapi'?{signingPath}:{}),...(mode==='weapi'?{weapiKey:secureHex(context,4).match(/../g).map(value=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[parseInt(value,16)%62]).join('')}:{})};if(hint['X-Netease-Yd-Device-Token'])sdkConfig.formFields=JSON.stringify({ydDeviceToken:String(hint['X-Netease-Yd-Device-Token'])});
 const wirePath=mode==='eapi'?path.replace(/^\/api\//,'/eapi/'):mode==='weapi'?path.replace(/^\/api\//,'/weapi/'):path;
 return {sdk:'netease.transport',sdkConfig,url:(extra.host||(mode==='weapi'?WEB:mode==='eapi'?EAPI:API))+wirePath,method:'POST',headers,body:wirePayload(payload,mode,extra.eapiNumericFields),responseEncoding:'utf8',...(extra.errorResponse===true?{errorResponse:true}:{})};
}
function request(path,body,context,state={},mode='api',extra={}){
 if((state.coreOperation||state.featureBound)&&integer(state.segmentRequests)>=4){const pending={path,body,mode,extra};if(state.coreOperation)return coreContinuation(context,state,pending);return hostEffect(context,{...state,nextRequest:pending},'source.continue',{},'requestContinue');}
 const store=state.store||newStore(context);
 const frame=wireRequest(path,object(body),context,store,mode,extra);return {request:frame,state:{...state,store,validatesAccount:path==='/api/w/nuser/account/get'||path==='/api/nuser/account/get',...(state.step==='mobileFinal'||state.step==='phoneReuseConfirm'?{loginCsrf:token(frame.headers.Cookie,'__csrf')}:{}) ,...((state.coreOperation||state.featureBound)?{segmentRequests:integer(state.segmentRequests)+1}:{})}};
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
 const body=parseResponseEnvelope(response);
 requireResponseCode(Number(body.code),allow);
 mergeCookies(state.store,response,context,state.validatesAccount&&Number(body.code)===200?responseAccountId(body):null);
 return body;
}
function page(items,params,total,more){const start=offset(params),size=limit(params);const values=items.slice(0,size);const next=start+values.length;const hasMore=!!more&&values.length>0||Number.isFinite(total)&&next<total&&values.length>0;return {items:values,hasMore,nextCursor:hasMore?String(next):null};}
function resourceArtwork(resourceId){const value=String(resourceId||'');if(!/^[1-9][0-9]{0,19}$/.test(value))return '';const key='3go8&$8*3*3h0k(2)2',xor=[...value].map((char,index)=>String.fromCharCode(char.charCodeAt(0)^key.charCodeAt(index%key.length))).join(''),hash=md5(xor),bytes=hash.match(/../g).map(value=>parseInt(value,16)),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';let encoded='';for(let i=0;i<bytes.length;i+=3){const bits=(bytes[i]<<16)|((bytes[i+1]||0)<<8)|(bytes[i+2]||0);encoded+=alphabet[bits>>>18&63]+alphabet[bits>>>12&63]+(i+1<bytes.length?alphabet[bits>>>6&63]:'=')+(i+2<bytes.length?alphabet[bits&63]:'=');}const last=Number(value.at(-1)),domain=last<2.5?1:last<5?2:last<7.5?3:4;return 'https://p'+domain+'.music.126.net/'+encoded+'/'+value+'.jpg';}
function artistData(value,detail={}){const strings=values=>[...new Set(array(values).filter(v=>typeof v==='string'&&v.trim()).slice(0,50))],aliases=strings(value.alias||value.alia),translatedNames=strings(value.transNames);return {artistId:id(value.id||value.artistId),name:text(value.name||value.nickname),artworkUrl:artwork(value.img1v1Url||value.picUrl||value.avatar||value.cover)||resourceArtwork(value.img1v1||value.picId||value.pic),description:text(value.briefDesc||value.description,10000),alternateNames:[...new Set([...aliases,...translatedNames])].slice(0,20),aliases,translatedNames,identities:strings([...array(value.identifyTag),...array(value.identities)]),expertise:array(detail.secondaryExpertIdentiy).filter(v=>typeof v.expertIdentiyName==='string'&&v.expertIdentiyName.trim()).map(v=>({name:text(v.expertIdentiyName,1000),...(v.expertIdentiyCount!=null?{count:integer(v.expertIdentiyCount)}:{})})),...(value.musicSize!=null?{trackCount:integer(value.musicSize)}:{}),...(value.albumSize!=null?{albumCount:integer(value.albumSize)}:{}),...(value.mvSize!=null?{musicVideoCount:integer(value.mvSize)}:{})};}
function artwork(url){const value=text(url,8192);if(!value)return '';const secure=value.startsWith('http://')?value.replace(/^http:/,'https:'):value.startsWith('https://')?value:'';return secure.replace(/^https:\/\/p[1-4]\.music\.126\.net\//i,'https://p1.music.126.net/');}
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
function scrub(value){if(Array.isArray(value))return value.slice(0,1000).map(scrub);if(value&&typeof value==='object'){const result={};for(const [key,entry]of Object.entries(value)){if(/cookie|password|checktoken|refreshtoken|accesstoken|tokenjsonstr|authorization|^token$|^csrf$|MUSIC_U|MUSIC_TU|MUSIC_A/i.test(key))continue;result[key]=scrub(entry);}return result;}return typeof value==='string'?value.slice(0,20000):value;}
function responseAccountId(body){
 const profile=object(body.profile||object(body.data).profile),account=object(body.account||object(body.data).account);
 const profileId=identifier(profile.userId),accountId=identifier(account.id);
 return profileId&&accountId&&profileId!==accountId?null:profileId||accountId;
}
function parseAccount(body,state,context){const profile=object(body.profile||object(body.data).profile),account=object(body.account||object(body.data).account),uid=responseAccountId(body);if(!uid||!authenticated(context,state.store))problem('AUTH_REQUIRED');state.uid=uid;if(has(state.store,'cookie'))state.store.credentialAccountId=uid;state.account={userId:state.uid,nickname:text(profile.nickname||account.userName),avatarUrl:artwork(profile.avatarUrl)};return state.account;}
function sessionAccount(context,params,continuation,state={}){accountRequired(context,state.store);const uid=continuation!=='account.get'?knownUid(context):null;if(uid)return afterAccount(continuation,params,context,{...state,params,uid});return request('/api/w/nuser/account/get',{},context,{...state,step:'account',continuation,params},'eapi');}

function detailRequest(trackIds,context,state){return request('/api/v3/song/detail',{c:JSON.stringify(trackIds.map(trackId=>({id:trackId})))},context,state);}
function searchRequest(params,context,state,legacy=false){
 const types={track:1,album:10,artist:100,playlist:1000},type=params.type||'track';
 if(!has(types,type))problem('UNSUPPORTED');
 const cloud=type==='track'&&!legacy;
 return request(cloud?'/api/cloudsearch/pc':'/api/search/get/',{s:text(params.query),type:types[type],limit:limit(params),offset:offset(params)},context,{...state,step:cloud?'trackSearch':'search'},'api',{errorResponse:cloud});
}
function searchPage(body,params,context,validateTrackPage=false){
 const type=params.type||'track',data=object(body.result),fields={track:'songs',artist:'artists',album:'albums',playlist:'playlists'};
 const rows=data[fields[type]];
 if(validateTrackPage&&!Array.isArray(rows)&&!(rows==null&&(data.songCount===0||data.songCount==='0')))problem('INVALID_RESPONSE','invalid-search-results',Number(body.code));
 const items=array(rows).map(value=>item(type,type==='track'?trackData(value):type==='album'?albumData(value):type==='artist'?artistData(value):playlistData(value,knownUid(context))));
 return page(items,params,Number(data.songCount||data.artistCount||data.albumCount||data.playlistCount)||undefined,items.length===limit(params));
}
function playlistRequest(playlistId,context,state){const n=state.playlistMetadataLimit??integer(state.params?.metadataLimit,1,1,5000);return request('/api/v6/playlist/detail',{id:id(playlistId),n,s:0},context,{...state,playlistMetadataLimit:n});}
function playlistTrackIds(playlist){
 const raw=playlist.trackIds;
 if(raw==null&&integer(playlist.trackCount)===0)return [];
 if(!Array.isArray(raw))problem('INVALID_RESPONSE',raw==null?'missing-track-index':'invalid-track-index');
 const all=raw.map(value=>identifier(value?.id)).filter(Boolean);
 if(raw.length&&!all.length)problem('INVALID_RESPONSE','invalid-track-ids');
 return all;
}
function libraryPlaylistsRequest(context,state){
 const kind=state.coreOperation==='library.savedPlaylists'?'collect':'create';
 const path=state.scopedPlaylists?'/api/user/playlist/'+kind:'/api/user/playlist';
 const fields=state.scopedPlaylists
  ?{userId:state.uid,offset:String(state.rawOffset),limit:String(limit(state.params)),isWebview:'true',includeRedHeart:'true',includeTop:'true'}
  :{uid:state.uid,offset:state.rawOffset,limit:100,total:true};
 return request(path,fields,context,{...state,step:'libraryPlaylists'},state.playlistMode);
}
function startLibraryPlaylists(operation,params,context,state){
 const liked=operation==='library.likedTracks',hasCursor=!liked&&params.cursor!=null;
 let cursor={rawOffset:0,skip:liked?0:integer(params.offset),scoped:true};
 if(hasCursor){
  try{cursor=JSON.parse(params.cursor);}catch(_){problem('INVALID_RESPONSE','invalid-library-cursor');}
  if(!Number.isSafeInteger(cursor?.rawOffset)||cursor.rawOffset<0||
     !Number.isSafeInteger(cursor.skip)||cursor.skip<0||cursor.skip>100||
     cursor.scoped!=null&&cursor.scoped!==true)problem('INVALID_RESPONSE','invalid-library-cursor');
 }
 return libraryPlaylistsRequest(context,{...state,rawOffset:cursor.rawOffset,remaining:cursor.skip,
  collected:[],scopedPlaylists:cursor.scoped===true,playlistMode:'weapi'});
}
function coreEffect(context,state,type,parameters,phase){const continuation=persistPlan('pending:core:'+state.coreOperation+':',context,state,{coreEffectPhase:phase});return done({hostEffect:{type,parameters},continuation},state,context);}
function coreContinuation(context,state,nextRequest){const continuation=persistPlan('pending:core:'+state.coreOperation+':',context,state,{nextRequest});return done({hostEffect:{type:'source.continue',parameters:{}},continuation},state,context);}
function resumeCore(operation,params,context){const continuation=object(params.$continuation);if(!Object.keys(continuation).length)return null;const state=continuationState(context,continuation,'pending:core:'+operation+':');if(state.coreOperation!==operation||state.nonce!==continuation.state?.nonce||state.expiresAt<=Date.now())problem('UNAVAILABLE');if(continuation.effect?.ok!==true)problem(continuation.effect?.code==='CANCELLED'?'CANCELLED':'UNAVAILABLE');const pending=state.nextRequest;delete state.nextRequest;delete state.nonce;delete state.expiresAt;state.segmentRequests=0;if(state.coreEffectPhase==='playlistProof'){delete state.coreEffectPhase;const proof=object(continuation.effect.result),original=object(state.params);if(!proof.checkToken||!proof.headerAntiCheatToken)problem('UNAVAILABLE');return request('/api/playlist/'+(original.saved?'subscribe':'unsubscribe'),{id:id(original.id||original.contentId),checkToken:nonempty(proof.checkToken,16000)},context,{...state,step:'confirm'},'eapi',{headers:{'X-Netease-Check-Token':'true','X-Netease-Anti-Cheat-Token':nonempty(proof.headerAntiCheatToken,16000)}});}if(!pending)problem('INVALID_RESPONSE');return request(pending.path,pending.body,context,state,pending.mode,pending.extra);}
const HOME_EXT={"fmName":{"fmTitle":"漫游","fmLongTitle":"私人漫游"},"currentExploreHomeType":"main","homeFrameworkType":"fastPlay","latitude":"4.9E-324","homeReqSource":"home","adSceneExt":"","clientLibraAbTest":{"similarFmNameTest0422":"c","fmNameTest0422":"c"},"network":"wifi","carrier":"","forceFreshForNewUser":false,"bluetooth":false,"requestLongVideoBanner":true,"currentNewUserExploreHomeType":"main","longitude":"4.9E-324","refreshAction":"init","firstRequestPerLaunch":true,"clientMobileSize":"{\"width\":720,\"length\":1475}","noteHomeType":"note"};
const HOME_DEMOTE=["PAGE_RECOMMEND_DAILY_RECOMMEND","PAGE_RECOMMEND_VIP_SMALL_CARD","PAGE_RECOMMEND_VIP_MODULE","PAGE_RECOMMEND_BANNER_6","PAGE_RECOMMEND_RADAR","PAGE_RECOMMEND_BANNER_1","PAGE_RECOMMEND_SPECIAL_CLOUD_VILLAGE_PLAYLIST","PAGE_RECOMMEND_SHORTCUT","PAGE_RECOMMEND_RED_SIMILAR_SONG","PAGE_RECOMMEND_PRIVATE_RCMD_SONG","PAGE_RECOMMEND_MIXED_ARTIST_PLAYLIST","PAGE_RECOMMEND_SURVEY","PAGE_RECOMMEND_PODCAST_MUSIC_RADIO","PAGE_RECOMMEND_NEW_SONG_AND_ALBUM","PAGE_RECOMMEND_RANK","PAGE_RECOMMEND_MUSIC_FM_LIST","PAGE_RECOMMEND_PODCAST_RADIO_PROGRAM"];
function localClientTime(){const now=new Date(),pad=value=>String(value).padStart(2,'0');return now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate())+' '+pad(now.getHours())+':'+pad(now.getMinutes())+':'+pad(now.getSeconds());}
function homeRequest(params,context,state){let frame={page:0,cursor:'0',order:null,loaded:[],callback:'',seen:[]};if(params.cursor!=null){try{frame=parseJSON(params.cursor);}catch(_){problem('INVALID_RESPONSE');}if(frame.v!==1||!Number.isInteger(frame.page)||frame.page<1||frame.page>=10||typeof frame.cursor!=='string'||!Array.isArray(frame.order)||!frame.order.length||frame.order.some(value=>typeof value!=='string')||!Array.isArray(frame.loaded)||!Array.isArray(frame.seen))problem('INVALID_RESPONSE');}
 const profile=mobileProfile(context),device=object(context.device),identity=wireIdentity(context,state.store),ext={...HOME_EXT,refreshAction:frame.page?'loadMore':'init',firstRequestPerLaunch:frame.page===0},ad={terminal:profile.mobilename,network:1,op:0,dev_type:1,pid:'4002',resolution:{width:720,height:1475},adReqId:identity.nuid+'_'+Date.now(),memory:'5885825024',disk:'52297560064',mobilename:profile.mobilename.replace(/\+/g,' '),ipv4:'127.0.0.2',ipv6:'',android_id:text(device.installationId||identity.nuid),manufacturer:text(device.brand||'Android'),lbs:'{"latitude":"4.9E-324","longitude":"4.9E-324"}',opensdkVer:638065664,wxApiVer:'0',wxInstalled:false,supportWechatCanvas:true,supportQuickApp:true,newAgent:profile.ua,useragent:profile.ua,teenMode:false,homePageType:1,sourceFrame:'note',subOsName:'',subOsVersion:'',bootMark:identity.nuid,updateMark:'183182981.779999997',vipRight:true,isNativeSampling:false};ad.ext={bannerRefreshTypes:'[0]',teenMode:ad.teenMode,homePageType:ad.homePageType,sourceFrame:ad.sourceFrame,opensdkVer:ad.opensdkVer,wxApiVer:ad.wxApiVer,wxInstalled:ad.wxInstalled,supportWechatCanvas:ad.supportWechatCanvas,supportQuickApp:ad.supportQuickApp,subOsName:ad.subOsName,subOsVersion:ad.subOsVersion,memory:ad.memory,disk:ad.disk,ipv4:ad.ipv4,ipv6:ad.ipv6,bootMark:ad.bootMark,updateMark:ad.updateMark};
 const fields={pageCode:'HOME_RECOMMEND_PAGE',isFirstScreen:frame.page?'false':'true',cursor:frame.cursor,refresh:frame.page===0&&params.refresh===true?'true':'false',widthDp:'1080',heightDp:'1920',loadedPositionCodes:frame.page?JSON.stringify(frame.loaded):'',clientCacheBlockCode:'[]',callbackParameters:text(frame.callback,1000),extJson:JSON.stringify(ext),pageStyleType:'cutBlock',adExtJson:JSON.stringify(ad),reqTimeStamp:String(Date.now()),clientTime:localClientTime(),ruleJson:'{}',algDemoteBlockCodeOrderList:JSON.stringify(HOME_DEMOTE),...(frame.order?{blockCodeOrderList:JSON.stringify(frame.order)}:{})};return request('/api/link/page/rcmd/resource/show',fields,context,{...state,step:'home',homeFrame:frame},'eapi');}
function homeContinuation(data,blocks,state){if(data.hasMore!==true)return null;const frame=state.homeFrame,order=parseJson(data.blockCodeOrderList,null),cursor=text(data.cursor,100);if(!Array.isArray(order)||!order.length||order.some(value=>typeof value!=='string'||!value)||!cursor||frame.page>=9)problem('INVALID_RESPONSE');const signature=md5(cursor+':'+JSON.stringify(order)),current=md5(frame.cursor+':'+JSON.stringify(frame.order));if(signature===current||frame.seen.includes(signature))problem('INVALID_RESPONSE');const next={v:1,page:frame.page+1,cursor,order,loaded:[...new Set([...frame.loaded,...blocks.map(value=>text(value.positionCode||value.blockCode)).filter(Boolean)])],callback:text(data.callbackParameters,1000),seen:[...frame.seen,current]};const serialized=JSON.stringify(next);if(serialized.length>4096)problem('INVALID_RESPONSE');return serialized;}
function homePage(sections,state){return {sections:sections.slice().sort((a,b)=>homePriority(a.id)-homePriority(b.id)),hasMore:state.homeNextCursor!=null,nextCursor:state.homeNextCursor};}
function startCore(operation,params,context,state){
 const p=object(params),resumed=resumeCore(operation,p,context);if(resumed)return resumed;const s=state||{params:p,store:newStore(context),coreOperation:operation,segmentRequests:0};s.params=p;
 switch(operation){
  case 'links.resolve':return done(resolveLink(p),s,context);
  case 'catalog.search':return searchRequest(p,context,s);
  case 'catalog.track':return detailRequest([id(p.trackId)],context,{...s,step:'track'});
  case 'catalog.tracks':{if(!Array.isArray(p.trackIds)||p.trackIds.length>1000)problem('INVALID_RESPONSE');const values=p.trackIds.map(value=>id(value));return values.length?detailRequest([...new Set(values)],context,{...s,step:'tracks',orderedIds:values}):done([],s,context);}
  case 'album.get':case 'album.tracks':return request('/api/v1/album/'+id(p.albumId),{},context,{...s,step:'album'});
  case 'artist.get':return request('/api/artist/head/info/get',{id:id(p.artistId)},context,{...s,step:'artist'});
  case 'artist.tracks':return request('/api/v1/artist/songs',{id:id(p.artistId),offset:offset(p),limit:limit(p),private_cloud:true,order:'hot',work_type:1},context,{...s,step:'artistTracks'});
  case 'artist.albums':return request('/api/artist/albums/'+id(p.artistId),{offset:offset(p),limit:limit(p),total:true},context,{...s,step:'artistAlbums'});
  case 'playlist.get':return playlistRequest(p.playlistId,context,{...s,step:'playlist'});
  case 'playlist.tracks':return playlistRequest(p.playlistId,context,{...s,step:'playlist'});
  case 'feed.home':return homeRequest(p,context,s);
  case 'feed.discover':{if(p.categoryId==='charts')return request('/api/toplist',{},context,{...s,step:'discoverCharts'});const category=CATEGORIES.includes(p.categoryId)?p.categoryId:'全部';const before=String(p.cursor||0);if(!/^[0-9]{1,19}$/.test(before))problem('INVALID_RESPONSE');return request('/api/playlist/highquality/list',{cat:category,limit:limit(p),lasttime:before,total:true},context,{...s,step:'discovery',category});}
  case 'account.get':if(!authenticated(context))return done(null,s,context);return sessionAccount(context,p,'account.get',s);
  case 'library.likedTracks':
  case 'library.createdPlaylists':case 'library.savedPlaylists':case 'library.savedAlbums':case 'library.followedArtists':
  case 'track.liked':case 'track.like':case 'collection.saved':case 'collection.save':
  case 'playlist.create':case 'playlist.update':case 'playlist.delete':case 'playlist.addTracks':case 'playlist.removeTracks':case 'playlist.reorderTracks':return state&&state.uid?afterAccount(operation,p,context,state):sessionAccount(context,p,operation,s);
  case 'playback.qualities':return detailRequest([id(p.trackId)],context,{...s,step:'qualityCatalog'});
  case 'playback.resolve':{const start=integer(p.cursor,0,0,9),at=QUALITIES.indexOf(p.quality||'exhigh');if(at<0)problem('UNSUPPORTED');const levels=QUALITIES.slice(at);if(start>=levels.length)problem('UNAVAILABLE');return qualityRequest(operation,p,context,{...s,step:'quality',levels,index:start,end:Math.min(start+4,levels.length)});}
  default:problem('UNSUPPORTED');
 }
}
function afterAccount(operation,p,context,state){
 const uid=state.uid;
 switch(operation){
  case 'library.createdPlaylists':case 'library.savedPlaylists':case 'library.likedTracks':return startLibraryPlaylists(operation,p,context,state);
  case 'library.savedAlbums':return request('/api/album/sublist',{offset:offset(p),limit:limit(p),total:true},context,{...state,step:'savedAlbums'},'weapi');
  case 'library.followedArtists':return request('/api/artist/sublist',{offset:offset(p),limit:limit(p),total:true},context,{...state,step:'followedArtists'},'weapi');
  case 'track.liked':{const values=p.trackIds==null?[id(p.trackId)]:ids(p.trackIds);if(!values.length||values.length>100)problem('INVALID_RESPONSE');return request('/api/song/like/check',{trackIds:JSON.stringify(values)},context,{...state,step:'liked',likedIds:values});}
  case 'track.like':if(typeof p.liked!=='boolean')problem('INVALID_RESPONSE');return request('/api/radio/like',{trackId:id(p.trackId),like:p.liked,alg:'itembased',time:'3'},context,{...state,step:'confirm'});
  case 'collection.saved':{const ref=object(p.ref);const type=p.type||ref.type,key=id(p.id||p.contentId||ref.contentId),owned={...state,collectionId:key};if(type==='playlist')return playlistRequest(key,context,{...owned,step:'savedPlaylist'});if(type==='artist')return artistSavedRequest(context,owned);if(type==='album')return request('/api/album/detail/dynamic',{id:key},context,{...owned,step:'savedAlbum'});problem('UNSUPPORTED');}
  case 'collection.save':{if(typeof p.saved!=='boolean')problem('INVALID_RESPONSE');const type=p.type,key=id(p.id||p.contentId);if(type==='artist')return request('/api/artist/'+(p.saved?'sub':'unsub'),{artistId:key,artistIds:JSON.stringify([key])},context,{...state,step:'confirm'},'weapi');if(type==='album')return request('/api/album/'+(p.saved?'sub':'unsub'),{id:key},context,{...state,step:'confirm'},'weapi');if(type==='playlist')return playlistRequest(key,context,{...state,step:'savePlaylistGuard'});problem('UNSUPPORTED');}
  case 'playlist.create':{if(p.privacy!=null&&typeof p.privacy!=='boolean'||p.type!=null&&!['NORMAL','VIDEO','SHARED'].includes(p.type))problem('INVALID_RESPONSE');return request('/api/playlist/create',{name:requireTitle(p.title),privacy:p.privacy===true?'10':'0',type:p.type||'NORMAL'},context,{...state,step:'created'});}
  default:return playlistRequest(p.playlistId,context,{...state,step:'editGuard'});
 }
}
function artistSavedRequest(context,state,albums=false){return request(albums?'/api/artist/albums/'+state.collectionId:'/api/v1/artist/'+state.collectionId,{limit:50,offset:0,total:true},context,{...state,step:albums?'savedArtistAlbums':'savedArtist'},'api',{errorResponse:true});}
function artistFollowed(body,artistId){const artist=object(body.artist);return String(artist.id)===artistId&&typeof artist.followed==='boolean'?artist.followed:null;}
function qualityRequest(operation,p,context,state){return request('/api/song/enhance/player/url/v1',{ids:JSON.stringify([id(p.trackId)]),level:state.levels[state.index],encodeType:'flac'},context,state,'eapi');}
/** Catalog candidates only; the host verifies full URLs before offering an account's qualities. */
function qualityCandidates(song,privilege){
 const flags=integer(privilege?.flag),fields=[['standard','l',0],['exhigh','h',0],['lossless','sq',0],['hires','hr',4096],['jyeffect','je',131072],['sky','sk',262144],['jymaster','jm',65536],['dolby','dl',16384]];
 return fields.filter(([,field,flag])=>['br','fid','size'].some(key=>{const value=object(song[field])[key];return (typeof value==='number'||typeof value==='string')&&Number.isFinite(Number(value))&&Number(value)>0;})||flag!==0&&(flags&flag)!==0).map(([quality])=>quality);
}
function fullAudio(body,trackId){return array(body.data).find(source=>String(source.id)===String(trackId)&&source.url&&source.freeTrialInfo==null&&Number(source.code)===200);}
function audioResource(source,context){const url=artwork(source.url);if(!url.startsWith('https://')||!QUALITIES.includes(source.level))problem('UNAVAILABLE');return {uri:url,quality:source.level,contentLength:integer(source.size,0,0,Number.MAX_SAFE_INTEGER)||undefined,contentId:text(source.md5,128)||undefined,mimeType:source.type==='flac'?'audio/flac':source.type==='mp3'?'audio/mpeg':source.type==='m4a'||source.type==='aac'?'audio/mp4':undefined,expiresAtMs:Date.now()+Math.max(1000,integer(source.expi,300)*1000-30000),cachePolicy:'ALLOW'};}
function homeCards(value,assumeType,depth=0){
 if(depth>18)return [];if(Array.isArray(value))return value.flatMap(v=>homeCards(v,assumeType,depth+1));if(!value||typeof value!=='object')return [];
 const key=value.resourceId||value.id,title=value.singleLineTitle||value.title||object(value.uiElement).mainTitle?.title||value.name,type=value.resourceType;
 if(key&&title&&(type==='song'||assumeType==='track')&&value.resourceId){try{return [item('track',{trackId:id(key),title:text(title),artists:value.artistName?[{name:text(value.artistName)}]:[],album:{title:''},durationMs:0,artworkUrl:artwork(value.coverImg||value.coverUrl||object(value.uiElement).image?.imageUrl)})];}catch(_){return [];}}
 if(key&&title&&(type==='playList'||type==='playlist'||assumeType==='playlist')&&value.resourceId){try{return [item('playlist',{playlistId:id(key),title:text(title),creatorName:'',trackCount:0,artworkUrl:artwork(value.coverImg||value.picUrl||object(value.uiElement).image?.imageUrl),editableActions:[]})];}catch(_){return [];}}
 return Object.values(value).flatMap(v=>homeCards(v,assumeType,depth+1));
}
const HOME_PLAYLIST_BLOCKS=['PAGE_RECOMMEND_RADAR','PAGE_RECOMMEND_SPECIAL_CLOUD_VILLAGE_PLAYLIST','PAGE_RECOMMEND_MIXED_ARTIST_PLAYLIST','PAGE_RECOMMEND_RANK','PAGE_RECOMMEND_MY_SHEET','PAGE_RECOMMEND_COMBINATION','PAGE_RECOMMEND_FEELING_PLAYLIST_LOCATION','PAGE_RECOMMEND_SCENE_PLAYLIST_LOCATION','PAGE_RECOMMEND_MONTH_YEAR_PLAYLIST'];
const HOME_SONG_BLOCKS=['PAGE_RECOMMEND_PRIVATE_RCMD_SONG','PAGE_RECOMMEND_RED_SIMILAR_SONG'];
function homeBlockData(block){const raw=parseJson(block.dslData,null);if(!raw||Array.isArray(raw)||typeof raw!=='object')return null;let data;if(raw.blockResource&&typeof raw.blockResource==='object'&&!Array.isArray(raw.blockResource))data=raw.blockResource;else{const entry=Object.entries(raw).filter(([,value])=>value&&typeof value==='object'&&!Array.isArray(value)).sort((a,b)=>b[0].length-a[0].length)[0];if(!entry)return null;data=entry[1];if(data.blockResource&&typeof data.blockResource==='object'&&!Array.isArray(data.blockResource))data=data.blockResource;}
 const code=block.positionCode||block.blockCode;if(code==='PAGE_RECOMMEND_DAILY_RECOMMEND')return array(data.resources).length?data:null;if(HOME_PLAYLIST_BLOCKS.includes(code)){const resources=Array.isArray(data.resources)?data.resources:code==='PAGE_RECOMMEND_RADAR'?data.blockResource:[];return array(resources).length>=(code==='PAGE_RECOMMEND_MY_SHEET'?2:1)?data:null;}if(HOME_SONG_BLOCKS.includes(code))return array(data.content?.items).some(value=>array(value.items).length)?data:null;return null;}
function homeBlockTitle(data,code){const value=HOME_SONG_BLOCKS.includes(code)?object(data.header).title:data.title;return typeof value==='string'&&value.trim()?value:'';}
function homePriority(code){const index=['PAGE_RECOMMEND_DAILY_RECOMMEND','PAGE_RECOMMEND_RADAR','PAGE_RECOMMEND_SPECIAL_CLOUD_VILLAGE_PLAYLIST','PAGE_RECOMMEND_RANK','PAGE_RECOMMEND_PRIVATE_RCMD_SONG'].indexOf(code);return index<0?1000:index;}
function homeCardKey(resource,cards){const key=text(resource.resourceId)==='null'?'':text(resource.resourceId),action=text(resource.action),fields=[text(resource.resourceType),key,action,...(!key&&!action?[text(resource.coverImg),text(resource.title)]:[])],identity=md5(fields.map(value=>value.length+':'+value).join(''));return identity+'#'+cards.filter(card=>card.id.startsWith(identity+'#')).length;}
function homeCoverWithoutOverlays(cover){let changed=false;const operations=String(cover||'').split(/%7c|\|/i),artwork=operations.map((operation,index)=>{const queryStart=index===0?operation.indexOf('?'):-1;if(index===0&&queryStart<0)return operation;const processor=index===0?operation.slice(queryStart+1):operation,parameters=processor.split('&'),watermark=parameters.findIndex(value=>value.split('=',1)[0].toLowerCase()==='watermark');if(watermark<0)return operation;changed=true;if(index>0)return null;const retained=parameters.slice(0,watermark).join('&');return operation.slice(0,queryStart)+(retained?'?'+retained:'');}).filter(value=>value!=null);return changed?artwork.join('%7C'):String(cover||'');}
function homeCardArtwork(value,separateCaptions=false){let cover=artwork(value);if(separateCaptions)cover=homeCoverWithoutOverlays(cover);const host=cover.match(/^https:\/\/([^/:?#]+)/i)?.[1]?.toLowerCase();return cover&&host&&(host==='music.126.net'||host.endsWith('.music.126.net'))&&!cover.includes('thumbnail')?cover+'?param=500y500':cover;}
function homePlaylistSection(data,code){const sectionTitle=homeBlockTitle(data,code)||(code==='PAGE_RECOMMEND_RADAR'?'雷达歌单':''),radar=code==='PAGE_RECOMMEND_RADAR',artist=code==='PAGE_RECOMMEND_MIXED_ARTIST_PLAYLIST'||sectionTitle.includes('热门金曲'),separate=radar||artist;let resources=array(Array.isArray(data.resources)?data.resources:radar?data.blockResource:[]);if(code==='PAGE_RECOMMEND_MY_SHEET')resources=resources.slice(0,-1);if(resources.length>100)problem('INVALID_RESPONSE');const cards=[],items=[];
 for(const resource of resources){if(!resource||typeof resource!=='object'||!identifier(resource.resourceId))continue;const playlistId=id(resource.resourceId),coverText=array(resource.resourceExtInfo?.coverText).filter(value=>typeof value==='string'),coverCaption=coverText.filter(value=>value.trim()).join(radar?'':' '),artistCaption=artist?array(resource.tags).filter(value=>typeof value==='string'&&value.trim()).join(''):'',originalTitle=text(resource.title),cover=homeCardArtwork(resource.coverImg,separate),title=radar?coverCaption:originalTitle,subtitle=radar?originalTitle:artist?(artistCaption||coverCaption):'',detail=resource.resourceInteractInfo?.playCount==null?null:text(resource.resourceInteractInfo.playCount);
  cards.push({id:homeCardKey(resource,cards),title,artworkUrl:cover,subtitle,coverCaptions:separate?[]:coverText,detail,titleMaxLines:separate?1:2,target:{kind:'content',contentRef:{type:'playlist',contentId:playlistId}}});if(originalTitle){const playCount=nonnegative(resource.resourceInteractInfo?.playCount);items.push(item('playlist',{playlistId,title:originalTitle,creatorName:'',trackCount:0,artworkUrl:cover,editableActions:[],...(playCount!=null?{playCount}:{})}));}
 }
 return {id:code,title:sectionTitle,layout:'PLAYLISTS',items:items.filter((value,index,all)=>all.findIndex(other=>other.playlist.playlistId===value.playlist.playlistId)===index),cards};}
function homeIdentifiers(value){const values=parseJson(value,[]);return [...new Set(array(values).map(value=>{if(typeof value!=='string'&&typeof value!=='number')return null;const match=String(value).trim().match(/^0*([1-9][0-9]{0,18})$/);return match&&(match[1].length<19||match[1]<='9223372036854775807')?match[1]:null;}).filter(Boolean))];}
function homePlaylistLink(value){if(typeof value!=='string')return null;const match=value.trim().match(/^orpheus:\/\/(playlist|nm)([^?#]*)(?:\?([^#]*))?$/i);if(!match)return null;let candidate;if(match[1].toLowerCase()==='playlist'){const path=match[2].match(/^\/([0-9]+)\/?$/);candidate=path?.[1];}else if(match[2].replace(/\/$/,'')==='/playlist/detail'){const query=String(match[3]||'').split('&').map(part=>part.split('=')).filter(pair=>decodeLink(pair[0])==='id');if(query.length!==1)return null;candidate=decodeLink(query[0].slice(1).join('='));}return homeIdentifiers(JSON.stringify([candidate]))[0]||null;}
function homeProgramTrack(program,resource={}){const song=object(program.mainSong),radio=object(program.radio);if(!song.id)problem('INVALID_RESPONSE');return {...trackData({...song,name:program.name||song.name||resource.title,dt:program.duration||song.duration||song.dt,album:{id:radio.id,name:radio.name||resource.subTitle,picUrl:program.coverUrl||resource.coverImg},artists:[{name:program.dj?.nickname||resource.subTitle||radio.name||'播客'}]}),artworkUrl:artwork(program.coverUrl||resource.coverImg||song.album?.picUrl)};}
function homeActionCards(value,depth=0,output=[]){
 if(depth>18||output.length>=30||!value||typeof value!=='object')return output;if(Array.isArray(value)){for(const item of value)homeActionCards(item,depth+1,output);return output;}
 const type=value.resourceType,resourceId=value.resourceId,title=text(value.singleLineTitle||value.title||value.uiElement?.mainTitle?.title).trim();let target=null;
 if(type&&title){try{switch(type){
  case 'dailySongs':target={kind:'route',route:'everyday',parameters:{}};break;
  case 'fm':target={kind:'radio',seedIds:identifier(resourceId)?[id(resourceId)]:[],similar:false};break;
  case 'similarSong':{const seedIds=homeIdentifiers(resourceId);if(seedIds.length)target={kind:'radio',seedIds,similar:true};break;}
  case 'star':if(identifier(resourceId)&&identifier(value.extInfo?.songId))target={kind:'queue',feature:'discovery',action:'homePlayback',parameters:{kind:'intelligence',playlistId:id(resourceId),songId:id(value.extInfo.songId)}};break;
  case 'podcast':case 'djprogram':if(identifier(resourceId))target={kind:'queue',feature:'discovery',action:'homePlayback',parameters:{kind:'podcast',programId:id(resourceId)}};break;
  case 'musicPodcast':{const dto=parseJson(value.programDTO,{}),program=object(dto.programData);if(program.mainSong?.id)target={kind:'queue',feature:'discovery',action:'homePlayback',parameters:{kind:'inlinePodcast',track:homeProgramTrack(program,value)}};break;}
  case 'nonstandard':{const playlistId=homePlaylistLink(value.action)||homePlaylistLink(parseJson(value.playBtnData,{}).detailUrl);if(playlistId)target={kind:'content',contentRef:{type:'playlist',contentId:playlistId}};break;}
  case 'similarArtist':{const artistId=homeIdentifiers(resourceId)[0];if(artistId)target={kind:'content',contentRef:{type:'artist',contentId:artistId}};break;}
  case 'playList':case 'playlist':if(identifier(resourceId))target={kind:'content',contentRef:{type:'playlist',contentId:id(resourceId)}};break;
  case 'song':if(identifier(resourceId))target={kind:'content',contentRef:{type:'track',contentId:id(resourceId)}};break;
 }}catch(_){target=null;}
 if(target){output.push({id:homeCardKey(value,output),title,artworkUrl:homeCardArtwork(value.coverImg||value.coverUrl||value.uiElement?.image?.imageUrl),subtitle:text(value.subTitle),iconUrl:artwork(value.iconDesc?.image),target});return output;}}
 for(const child of Object.values(value))homeActionCards(child,depth+1,output);return output;
}
function homeTitle(value,depth=0){if(depth>12||!value||typeof value!=='object')return null;const direct=object(value.header).title||object(value.uiElement).subTitle?.title||object(value.uiElement).mainTitle?.title;if(typeof direct==='string'&&direct.trim())return direct;for(const entry of Object.values(value)){const found=homeTitle(entry,depth+1);if(found)return found;}return null;}
function respondCore(operation,response,state,context){
 const p=state.params||{};let body,playlistPage;
 try{
  body=parseResponse(response,state,context,state.step==='confirm'&&operation==='playlist.addTracks'?[502]:[]);
  if(state.step==='trackSearch')return done(searchPage(body,p,context,true),state,context);
  if(state.step==='libraryPlaylists'){
   playlistPage=state.scopedPlaylists?object(body.data):body;
   if(state.scopedPlaylists&&playlistPage!==body.data)problem('INVALID_RESPONSE','invalid-playlist-data',Number(body.code));
   if(!Array.isArray(playlistPage.playlist))problem('INVALID_RESPONSE',playlistPage.playlist==null?'missing-playlist-list':'invalid-playlist-list',Number(body.code));
   if(playlistPage.more===true&&!playlistPage.playlist.length)problem('INVALID_RESPONSE','empty-playlist-page',Number(body.code));
  }
 }catch(error){
  if(state.step==='trackSearch'&&error.sourceCode!=='CANCELLED')return withDiagnostic(searchRequest(p,context,state,true),error);
  if(state.step==='savedArtist'&&error.sourceCode!=='CANCELLED')return artistSavedRequest(context,state,true);
  if(state.step==='account'&&!state.accountFallback)return withDiagnostic(request('/api/nuser/account/get',{},context,{...state,accountFallback:true},'eapi'),error);
  if(state.step==='libraryPlaylists'&&['INVALID_RESPONSE','UNAVAILABLE','NOT_FOUND'].includes(error.sourceCode)){
   if(state.playlistMode==='weapi')return withDiagnostic(libraryPlaylistsRequest(context,{...state,playlistMode:'eapi'}),error);
   if(state.scopedPlaylists&&state.rawOffset===0&&(p.cursor==null||operation==='library.likedTracks')){
    return withDiagnostic(libraryPlaylistsRequest(context,{...state,scopedPlaylists:false,playlistMode:'weapi'}),error);
   }
  }
  throw error;
 }
 switch(state.step){
  case 'account':{
   const account=parseAccount(body,state,context);
   if(state.continuation!=='account.get')return afterAccount(state.continuation,p,context,state);
   const raw=object(body.profile||body.data?.profile);
   const value={accountId:state.uid,displayName:account.nickname||state.uid,avatarUrl:account.avatarUrl,
    sessionRevision:text(object(context.config).sessionRevision||''),membership:profileMembership(raw)};
   return withAccountMembership(raw,value,state,context);
  }
  case 'search':return done(searchPage(body,p,context),state,context);
  case 'track':{const privileges=privilegeMap(body.privileges),song=array(body.songs).find(value=>String(value.id)===String(p.trackId));return done(song?trackData(song,privileges.get(String(song.id))):null,state,context);}
  case 'tracks':{if(!Array.isArray(body.songs))problem('INVALID_RESPONSE','invalid-song-list',Number(body.code));const privileges=privilegeMap(body.privileges),requested=new Set(state.orderedIds),tracks=new Map(mapped(body.songs.filter(value=>requested.has(String(value?.id))),value=>{const track=trackData(value,privileges.get(String(value?.id)));if(!track.title.trim())problem('INVALID_RESPONSE');track.artists=track.artists.filter(artist=>artist.name.trim());return track;}).map(track=>[track.trackId,track]));return done(state.orderedIds.map(value=>tracks.get(value)).filter(Boolean),state,context);}
  case 'album':{
   const album=object(body.album);
   if(String(album.id)!==String(p.albumId))problem('NOT_FOUND');
   const detail=albumData(album),songs=array(body.songs);
   const project=song=>{const track=trackData(song);if(!track.artworkUrl)track.artworkUrl=detail.artworkUrl;return track;};
   if(operation==='album.get'){
    if(p.includeTracks!==false&&(p.metadataLimit!=null||p.includeTracks===true)&&Array.isArray(body.songs)&&songs.length<=100000&&body.more!==true&&detail.trackCount<=songs.length){
     try{
      const trackIds=songs.map(song=>id(song?.id||song?.songId));
      const tracks=mapped(songs.slice(0,integer(p.metadataLimit,30,1,5000)),song=>{const track=project(song);if(!track.title.trim())problem('INVALID_RESPONSE');track.artists=track.artists.filter(artist=>artist.name.trim());return track;});
      return done({...detail,trackIds,tracks},state,context);
     }catch(_){/* Preserve plain metadata when the service does not supply a complete valid index. */}
    }
    return done(detail,state,context);
   }
   const start=offset(p),tracks=songs.slice(start,start+limit(p)).map(project);
   return done(page(tracks,p,songs.length,false),state,context);
  }
  case 'artist':{const artist=object(object(body.data).artist);if(String(artist.id)!==String(p.artistId))problem('NOT_FOUND');return done(artistData(artist,object(body.data)),state,context);}
  case 'artistTracks':return done(page(array(body.songs).slice(0,limit(p)).map(trackData),p,Number(body.total)||undefined,body.more===true),state,context);
  case 'artistAlbums':return done(page(array(body.hotAlbums).map(albumData),p,undefined,body.more===true),state,context);
  case 'playlist':case 'likedPlaylist':{
   const playlist=object(body.playlist);
   if(String(playlist.id)!==String(state.playlistId||p.playlistId))problem('NOT_FOUND',playlist===body.playlist?'playlist-id-mismatch':'missing-playlist-detail',Number(body.code));
   const allIds=playlistTrackIds(playlist);
   const privileges=privilegeMap(body.privileges),allowed=new Set(allIds),tracks=mapped(array(playlist.tracks).filter(value=>allowed.has(String(value?.id))),value=>{const track=trackData(value,privileges.get(String(value?.id)));if(!track.title.trim())problem('INVALID_RESPONSE');track.artists=track.artists.filter(artist=>artist.name.trim());return track;}),detail={...playlistData(playlist,state.uid||knownUid(context)),trackCount:allIds.length,trackIds:allIds,tracks};
   if(operation==='playlist.get'||p.metadataOnly===true)return done(detail,state,context);
   const start=offset(p),slice=allIds.slice(start,start+limit(p)),byId=new Map(tracks.map(track=>[track.trackId,track]));
   if(slice.every(id=>byId.has(id))){const values=slice.map(id=>byId.get(id)),more=start+slice.length<allIds.length;return done({items:operation==='library.likedTracks'?values.map(value=>item('track',value)):values,hasMore:more,nextCursor:more?String(start+slice.length):null,playlistId:detail.playlistId},state,context);}
   return detailRequest(slice,context,{...state,step:'playlistTracks',orderedIds:slice,nextOffset:start+slice.length,total:allIds.length,playlistId:detail.playlistId});
  }
  case 'playlistTracks':{const privileges=privilegeMap(body.privileges),tracks=new Map(mapped(body.songs,value=>trackData(value,privileges.get(String(value?.id)))).map(track=>[track.trackId,track])),values=state.orderedIds.map(key=>tracks.get(key)).filter(Boolean),more=state.nextOffset<state.total;return done({items:operation==='library.likedTracks'?values.map(v=>item('track',v)):values,hasMore:more,nextCursor:more?String(state.nextOffset):null,playlistId:state.playlistId||p.playlistId},state,context);}
  case 'savedAlbums':return done(page(mapped(body.data,v=>item('album',albumData({...v,artists:v.artists||v.artist}))),p,Number(body.count)||undefined,body.hasMore===true),state,context);
  case 'followedArtists':return done(page(mapped(body.data,v=>item('artist',artistData(v))),p,Number(body.count)||undefined,body.hasMore===true),state,context);
  case 'libraryPlaylists':{
   const playlists=playlistPage.playlist,base=state.rawOffset,next=base+playlists.length,more=playlistPage.more===true;
   const cursorContext=state.scopedPlaylists?{scoped:true}:{};
   if(operation==='library.likedTracks'){const likedId=playlists.filter(v=>String(v?.creator?.userId)===state.uid&&integer(v.specialType)===5).map(v=>identifier(v.id)).find(Boolean);if(!likedId){if(more)return libraryPlaylistsRequest(context,{...state,rawOffset:next});return done({items:[],hasMore:false},state,context);}return playlistRequest(likedId,context,{...state,step:'likedPlaylist',playlistId:likedId});}
   const created=operation==='library.createdPlaylists',remaining=state.remaining;
   const selected=mapped(playlists,v=>typeof v?.name==='string'&&text(v.name).trim()&&(String(v.creator?.userId)===state.uid)===created?item('playlist',playlistData(v,state.uid)):null);
   const consumed=Math.min(remaining,selected.length),values=selected.slice(consumed,consumed+limit(p)-state.collected.length);state.collected.push(...values);state.remaining=remaining-consumed;
   const remainingInPage=selected.length-consumed-values.length;
   if(state.collected.length<limit(p)&&more)return libraryPlaylistsRequest(context,{...state,rawOffset:next});
   const nextCursor=remainingInPage>0?JSON.stringify({...cursorContext,rawOffset:base,skip:consumed+values.length}):more?JSON.stringify({...cursorContext,rawOffset:next,skip:0}):null;
   return done({items:state.collected,hasMore:nextCursor!=null,nextCursor},state,context);
  }
  case 'liked':{if(!Array.isArray(body.ids))problem('INVALID_RESPONSE');const liked=body.ids.map(value=>id(value));if(liked.some(value=>!state.likedIds.includes(value)))problem('INVALID_RESPONSE');return done(p.trackIds==null?liked.includes(String(p.trackId)):{items:state.likedIds.map(trackId=>({trackId,liked:liked.includes(trackId)}))},state,context);}
  case 'savedPlaylist':{const playlist=object(body.playlist);if(String(playlist.id)!==state.collectionId||typeof playlist.subscribed!=='boolean')problem('INVALID_RESPONSE');return done(playlist.subscribed,state,context);}
  case 'savedArtist':case 'savedArtistAlbums':{const followed=artistFollowed(body,state.collectionId);if(followed!=null)return done(followed,state,context);if(state.step==='savedArtist')return artistSavedRequest(context,state,true);problem('INVALID_RESPONSE');}
  case 'savedAlbum':{if(typeof body.isSub==='boolean')return done(body.isSub,state,context);if(body.isSub!=null||typeof body.subscribed!=='boolean')problem('INVALID_RESPONSE');return done(body.subscribed,state,context);}
  case 'savePlaylistGuard':{const playlist=object(body.playlist),requestedId=id(p.id||p.contentId),creatorId=identifier(playlist.creator?.userId);if(String(playlist.id)!==requestedId||!creatorId)problem('INVALID_RESPONSE');if(creatorId===state.uid)problem('UNSUPPORTED');return coreEffect(context,state,'sdk.call',{name:'netease.securityHeaders',arguments:{}},'playlistProof');}
  case 'created':{if(!ownPlaylist(body.playlist,state.uid))problem('INVALID_RESPONSE');const created=playlistData(body.playlist,state.uid);if(description(p.description)!=null)return request('/api/playlist/desc/update',{id:created.playlistId,desc:p.description},context,{...state,step:'createdDescription',created},'weapi');return done(created,state,context);}
  case 'createdDescription':if(Number(body.code)!==200)problem('INVALID_RESPONSE');return done({...state.created,description:p.description},state,context);
  case 'editGuard':{
   const playlist=object(body.playlist);if(String(playlist.id)!==String(p.playlistId)||!ownPlaylist(playlist,state.uid))problem('UNAVAILABLE');
   if(operation==='playlist.delete')return request('/api/playlist/remove',{ids:JSON.stringify([id(p.playlistId)])},context,{...state,step:'confirm'});
   if(operation==='playlist.update'){const title=p.title==null?null:requireTitle(p.title),desc=description(p.description);if(title==null&&desc==null)problem('UNSUPPORTED');if(title!=null)return request('/api/playlist/update/name',{id:id(p.playlistId),name:title},context,{...state,step:desc!=null?'descriptionAfterName':'confirm'},'weapi');return request('/api/playlist/desc/update',{id:id(p.playlistId),desc},context,{...state,step:'confirm'},'weapi');}
   const values=ids(p.trackIds);if(!values.length)problem('INVALID_RESPONSE');let op=operation==='playlist.addTracks'?'add':'del';
   if(operation==='playlist.reorderTracks'){const original=playlistTrackIds(playlist);if(original.length!==values.length||new Set(values).size!==values.length||values.some(v=>!original.includes(v)))problem('INVALID_RESPONSE');op='update';}
   return request('/api/playlist/manipulate/tracks',{op,pid:id(p.playlistId),trackIds:JSON.stringify(values),imme:'true'},context,{...state,step:'confirm'});
  }
  case 'descriptionAfterName':if(Number(body.code)!==200)problem('INVALID_RESPONSE');return request('/api/playlist/desc/update',{id:id(p.playlistId),desc:p.description},context,{...state,step:'confirm'},'weapi');
  case 'confirm':if(Number(body.code)!==200&&!(operation==='playlist.addTracks'&&Number(body.code)===502))problem('INVALID_RESPONSE');return done(true,state,context);
  case 'qualityCatalog':{const song=array(body.songs).find(value=>String(value.id)===String(p.trackId)),privilege=array(body.privileges).find(value=>String(value.id)===String(p.trackId));return done(song?qualityCandidates(song,privilege):[],state,context);}
  case 'quality':{
   const found=fullAudio(body,p.trackId),source=found?{...found,level:found.level==null||String(found.level).trim()===''?state.levels[state.index]:String(found.level).toLowerCase()}:null;if(source&&QUALITIES.includes(source.level))return done(audioResource(source,context),state,context);
   state.index++;if(state.index<state.end)return qualityRequest(operation,p,context,state);
   if(state.index<state.levels.length)return done({nextCursor:String(state.index)},state,context);problem('UNAVAILABLE');
  }
  case 'discoverCharts':return done({sections:[{id:'charts',title:'排行榜',layout:'PLAYLISTS',items:mapped(body.list,value=>item('playlist',playlistData(value,knownUid(context))))}],categories:[{id:'charts',title:'排行榜'},...CATEGORIES.map(value=>({id:value,title:value}))],hasMore:false},state,context);
  case 'discovery':{const values=array(body.playlists).map(v=>item('playlist',playlistData(v,knownUid(context)))),more=body.more===true&&values.length>0,cursor=String(body.lasttime||'');if(more&&(!/^[1-9][0-9]*$/.test(cursor)||cursor===String(p.cursor||0)))problem('INVALID_RESPONSE');return done({sections:[{id:'playlists-'+state.category,title:state.category==='全部'?'精选歌单':state.category,layout:'PLAYLISTS',items:values}],categories:CATEGORIES.map(value=>({id:value,title:value})),hasMore:more,nextCursor:more?cursor:null},state,context);}
  case 'home':{
   const data=object(body.data?.data||body.data),blocks=array(data.blocks||data.block||body.blocks),sections=[];state.homeNextCursor=homeContinuation(data,blocks,state);
   for(const block of blocks.slice().sort((a,b)=>homePriority(a.positionCode||a.blockCode)-homePriority(b.positionCode||b.blockCode))){const data=homeBlockData(block);if(!data)continue;const code=text(block.positionCode||block.blockCode||'home-'+sections.length);if(state.homeFrame.loaded.includes(code)||sections.some(value=>value.id===code))continue;if(HOME_PLAYLIST_BLOCKS.includes(code)){const section=homePlaylistSection(data,code);if(section.cards.length)sections.push(section);continue;}const assume=HOME_SONG_BLOCKS.includes(code)?'track':HOME_PLAYLIST_BLOCKS.includes(code)?'playlist':null;const cards=homeCards(data,assume).filter((v,i,a)=>a.findIndex(x=>x.type===v.type&&x[v.type][v.type+'Id']===v[v.type][v.type+'Id'])===i).slice(0,30),actions=code==='PAGE_RECOMMEND_DAILY_RECOMMEND'?homeActionCards(data||block):[];if(cards.length||actions.length)sections.push({id:code,title:homeBlockTitle(data,code),layout:code==='PAGE_RECOMMEND_DAILY_RECOMMEND'?'HERO':cards.every(x=>x.type==='track')?'TRACKS':'PLAYLISTS',items:cards,...(actions.length?{cards:actions}:{})});}
   const trackIds=sections.flatMap(section=>section.items).filter(v=>v.type==='track').map(v=>v.track.trackId);
   if(trackIds.length)return detailRequest([...new Set(trackIds)].slice(0,100),context,{...state,step:'homeTracks',sections});
   if(sections.length||state.homeNextCursor||state.homeFrame.page>0)return done(homePage(sections,state),state,context);
   return request('/api/personalized/playlist',{limit:limit(p),total:true,n:1000},context,{...state,step:'homeFallback'});
  }
  case 'homeTracks':{const privileges=privilegeMap(body.privileges),details=new Map(array(body.songs).map(song=>[String(song.id),trackData(song,privileges.get(String(song?.id)))]));const sections=state.sections.map(section=>({...section,items:section.items.map(value=>value.type==='track'?(details.has(value.track.trackId)?item('track',details.get(value.track.trackId)):null):value).filter(Boolean)})).filter(section=>section.items.length||section.cards?.length);return done(homePage(sections,state),state,context);}
  case 'homeFallback':return done({sections:[{id:'recommend',title:'为你推荐',layout:'PLAYLISTS',items:array(body.result).slice(0,limit(p)).map(value=>item('playlist',playlistData({...value,coverImgUrl:value.picUrl},knownUid(context))))}],hasMore:false},state,context);
  default:problem('INVALID_RESPONSE');
 }
}

function decodeLink(value){try{return decodeURIComponent(String(value).replace(/\+/g,' '));}catch(_){return null;}}
function linkQuery(query){const result={};for(const part of String(query||'').split(/[&#]/).slice(0,30)){const split=part.indexOf('=');if(split<0)continue;const name=decodeLink(part.slice(0,split)),value=decodeLink(part.slice(split+1));if(name&&value!=null)result[name.toLowerCase()]=value.trim();}return result;}
function resolveLink(params){const raw=text(params.url||params.text,16000).trim().replace(/&amp;/g,'&');const candidates=(raw.match(/https?:\/\/[^\s<>]+/gi)||[raw]).slice(0,16);for(let candidate of candidates){candidate=candidate.replace(/[.,，。]+$/,'');const match=candidate.match(/^https?:\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i);if(!match||!['music.163.com','y.music.163.com','st.music.163.com'].includes(match[1].toLowerCase()))continue;let path=match[2],query=match[3]||'';if(match[4]&&/^\/?(?:song|playlist|album|artist)(?:\?|$)/i.test(match[4])){const fragment=match[4].split('?');path='/'+fragment[0].replace(/^\//,'');query=fragment.slice(1).join('?');}const values=linkQuery(query),kind=path.replace(/\/$/,'').split('/').at(-1)?.toLowerCase();if(path.toLowerCase().includes('/listen-together/')){const invitation=linkQuery(query+'&'+(match[4]||'')),roomId=invitation.roomid,inviterId=invitation.inviterid||invitation.inviteruid;if(roomId&&inviterId&&roomId.length<=2048&&inviterId.length<=2048)return {featureRoute:'listen_together',parameters:{invitation:{roomId,inviterId,...(identifier(invitation.songid)?{songId:identifier(invitation.songid)}:{})},invitationText:raw}};}const type={song:'track',playlist:'playlist',album:'album',artist:'artist'}[kind];if(type&&identifier(values.id))return {contentRef:{providerId:ID,type,contentId:identifier(values.id)}};}return null;}

function nullableText(value){return text(value).trim()||null;}
// NetEase's Android static badges from /api/vipnewcenter/app/vip/logo (osTypeList=1).
// The two arrays follow the service's normal.v0 through normal.v7 order.
const NETEASE_VIP_ICONS={
 vipIcon:[
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582124119/201b/4a2b/636c/1d1dbc6b0766e867f992f24974bd9e8d.png',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582186486/9f31/5cfe/207c/2846c11ce0bd05aae1754aed7e63ca58.png',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582188103/1854/6c02/1504/df5815d7c9784ad27e150a951f70ec39.png',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582188099/3419/2b65/d241/bd664461c263a2dfdbf631bb9848ee3e.png',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582187192/1052/507f/a9f6/37b6f5c7730daf96a992accb35092511.png',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582188100/ca7f/f3f7/f591/a142a567c050a4a860ee77765270db57.png',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582187196/ecde/1b79/d752/ec1b8f20854d06bba52ed022d28871d6.png',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582185437/838c/3e35/26c7/1483dd70f2bbbf601f095dff56c603b8.png'
 ],
 svipIcon:[
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582306080/a905/24c9/63cd/1d065fb7c32a5fe002d223f9ed8945f3.png',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582306084/a92d/fb81/40f0/0c69cf6a7c14c92a1d4829f41fa2fc3b.png',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582305305/0938/7592/4409/564575bd8e8802769a9ebc41fd66949d.png',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582303786/0ba4/ba3f/118b/7d96166139da74ba6f02e7eaf911f3e1.png',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582306088/9767/7d05/01aa/df3ff06ec463f86efb00e1e99ffdcef6.png',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582306083/5e53/1723/0a6f/2175b2729fd2d777eb9f3ce46a21ebc0.png',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582302730/ad61/5fd7/b07e/256f9d72ab3372c84f89cbe19b5d4762.png',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582305307/8bab/f0f1/ba3f/3f574fb88acef4c7e5bc441d2f12fd5b.png'
 ],
};
// NetEase's Android animated WebP badges from /api/vipnewcenter/app/vip/logo (osTypeList=2).
// The two arrays follow the service's flash.v0 through flash.v7 order.
const NETEASE_DYNAMIC_VIP_ICONS={
 vipIcon:[
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32141379825/38a5/43a5/79d3/b71cbffe50f3bd5d21fea4fee0f28433.webp',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32141387354/ccf7/52e6/a3c7/edcb0a1bddc423b8efd23a55e70ecff1.webp',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32141390014/d816/86b3/2db8/631f4468ca344af5caad8d1875d0453e.webp',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32141390012/8f22/7796/8597/3c4e43ad7036268bd80ec4a4d7623d61.webp',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32141385845/1920/a68a/ee92/8f89aff7cbc6122eeb7c2d78e0b7c5fc.webp',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32141386672/0d87/87cf/93f7/7ec3aad495032568774a84f964806303.webp',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32141388259/2ff9/0285/5c0d/67aabccc4753db74b7f3aee9e485bf7d.webp',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32141388261/a2e9/3284/e98d/937112ec4f5a78553946211a9794eb21.webp'
 ],
 svipIcon:[
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32583288176/8e6a/f3d5/3255/9328d77966414188659c9c07dbe6a13e.webp',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582487464/2e1f/ecdc/229f/cbd1adbf4f4e2152424affdbcc6068a1.webp',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582487465/131d/6e6a/8b8d/375f2af414ef6aa599ab4bb26c2f3333.webp',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582486577/ab6f/56b2/32fd/0f4f364a25a9da04bbf2ce43cde75314.webp',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582489371/5955/f627/5eb6/ec7bb5007dcdec759352fc2d02b1c805.webp',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582486576/eca5/2cd4/7de6/cabfdcbd5b9128f6691eb740615dec17.webp',
  'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582487467/9486/1d22/0ffd/b31ece10bfab6821ee61d53f86114def.webp',
  'https://p6.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/32582487466/d33c/1c00/03f4/11bb2079fc3623156679d27f9b99fcb4.webp'
 ],
};
function animatedBadgeUrl(value){
 const url=artwork(value);
 return url&&/\.(?:webp|gif)(?:$|\?)/i.test(url)?url:'';
}
function membershipFromRights(rights){
 const now=Number(rights.now)||Date.now();
 const tiers=[
  ['redplus',[300],'黑胶 SVIP','svipIcon'],
  ['associator',[100],'黑胶 VIP','vipIcon'],
  ['musicPackage',[230],'豪华音乐包',null],
  ['musicPackage',[220],'音乐包',null],
  ['musicPackage',[210],'体验音乐包',null]
 ];
 for(const [key,codes,title,icons] of tiers){
  const entitlement=rights[key];
  if(!entitlement||!codes.includes(Number(entitlement.vipCode)))continue;
  if(entitlement.rights===false||entitlement.expireTime!=null&&Number(entitlement.expireTime)<=now)continue;
  if(entitlement.rights!==true&&!(Number(entitlement.expireTime)>now))continue;
  const level=icons?integer(rights.redVipLevel??entitlement.vipLevel):0;
  const packageIcon=key==='musicPackage'&&Number(entitlement.vipCode)===220
   ?'https://p5.music.126.net/obj/wonDlsKUwrLClGjCm8Kx/21892874340/50e6/e81d/5292/2d693cbb98954e28d4d9fdb11be99a8b.png':'';
  const iconUrl=artwork(rights.memberLogo?.url)||artwork(entitlement.iconUrl)||NETEASE_VIP_ICONS[icons]?.[level]||packageIcon;
  const dynamicIconUrl=animatedBadgeUrl(rights.memberLogo?.dynamicUrl)
   ||animatedBadgeUrl(rights.memberLogo?.flashUrl)
   ||animatedBadgeUrl(rights.memberLogo?.url)
   ||animatedBadgeUrl(entitlement.dynamicIconUrl)
   ||NETEASE_DYNAMIC_VIP_ICONS[icons]?.[level]
   ||'';
  return {
   label:level?title+' '+level:title,
   ...(iconUrl?{iconUrl}:{}),
   ...(dynamicIconUrl&&dynamicIconUrl!==iconUrl?{dynamicIconUrl}:{})
  };
 }
 return null;
}
function profileMembership(profile){
 if(profile.vipRights)return membershipFromRights(profile.vipRights);
 return [1,10,11].includes(Number(profile.vipType))?{label:'VIP'}:null;
}
function withAccountMembership(profile,value,state,context){
 if(profile.vipRights||profile.vipType===0||profile.vipType==='0')return done(value,state,context);
 return request('/api/music-vip-membership/client/vip/info',{userId:state.uid},context,
  {...state,step:'accountMembership',profileResult:value},'eapi',{errorResponse:true});
}
function respondAccountMembership(response,state,context){
 const value=state.profileResult;
 // This optional lookup must never replace or expire the already verified session.
 try{
  const body=parseResponseEnvelope(response),rights=body.data;
  if(Number(body.code)===200&&rights&&String(rights.userId)===state.uid){
   value.membership=membershipFromRights(rights);
  }
 }catch(error){if(!error.sourceCode)throw error;}
 return done(value,state,context);
}
function profileData(value){const v=object(value);if(!v.userId&&!v.id)problem('INVALID_RESPONSE');const artist=identifier(v.artistId);return {id:id(v.userId||v.id),nickname:text(v.nickname)||'NetEase user',membership:profileMembership(v),avatarUrl:artwork(v.avatarUrl)||null,backgroundUrl:artwork(v.backgroundUrl)||null,signature:nullableText(v.signature),follows:v.follows==null?null:integer(v.follows),followers:v.followeds==null?null:integer(v.followeds),eventCount:v.eventCount==null?null:integer(v.eventCount),playlistCount:v.playlistCount==null?null:integer(v.playlistCount),playlistSubscribedCount:v.playlistBeSubscribedCount==null?null:integer(v.playlistBeSubscribedCount),artistId:artist,hasVerifiedIdentity:!!artist||v.authStatus===1||integer(v.userType)>0||integer(v.mainAuthType?.type)>0||array(v.allAuthTypes).some(auth=>integer(auth.type)>0)};}
function accountPlaylistData(value){return {id:id(value.id),name:text(value.name)||'Playlist',coverUrl:artwork(value.coverImgUrl||value.picUrl)||null,trackCount:integer(value.trackCount),creatorId:value.creator?.userId?id(value.creator.userId):null,creatorName:nullableText(value.creator?.nickname)};}
function accountSongData(value,playedAt){
 const track=trackData(value);
 return {id:track.trackId,name:track.title,artists:track.artists.map(v=>v.name),album:track.album.title,coverUrl:track.artworkUrl||null,durationMs:track.durationMs,artistIds:track.artists.map(v=>v.artistId).filter(Boolean),albumId:track.album.albumId||'0',
  playedAt:!Number.isSafeInteger(Number(playedAt))||Number(playedAt)<=0?null:(Number(playedAt)<100000000000?Number(playedAt)*1000:Number(playedAt)),
  ...(track.hasAlternateVersion?{hasAlternateVersion:true}:{})};
}
function podcastHost(value){return value?{id:value.userId?String(value.userId):'0',nickname:text(value.nickname)||'NetEase host',avatarUrl:artwork(value.avatarUrl)||null}:null;}
function podcastData(value){return {id:id(value.id),name:text(value.name)||'Unknown podcast',picUrl:artwork(value.picUrl)||null,description:nullableText(value.desc),recommendation:nullableText(value.rcmdText||value.rcmdtext),categoryId:value.categoryId==null?null:String(value.categoryId),category:nullableText(value.category),secondCategory:nullableText(value.secondCategory),programCount:integer(value.programCount),subscriberCount:integer(value.subCount,0,0,Number.MAX_SAFE_INTEGER),playCount:integer(value.playCount,0,0,Number.MAX_SAFE_INTEGER),host:podcastHost(value.dj),isSubscribed:value.subed===true,feeType:value.radioFeeType==null?null:integer(value.radioFeeType),isPrivate:value.privacy===true||value.privacy===1};}
function programData(value){const radio=object(value.radio);return {id:id(value.id),name:text(value.name)||'Unknown episode',coverUrl:artwork(value.coverUrl||radio.picUrl)||null,description:nullableText(value.description),createTime:value.createTime||null,durationMs:integer(value.duration,0,0,Number.MAX_SAFE_INTEGER),listenerCount:integer(value.listenerCount,0,0,Number.MAX_SAFE_INTEGER),likedCount:integer(value.likedCount,0,0,Number.MAX_SAFE_INTEGER),commentCount:integer(value.commentCount,0,0,Number.MAX_SAFE_INTEGER),serialNumber:value.serialNum==null?null:integer(value.serialNum),radioId:radio.id?String(radio.id):'0',radioName:text(radio.name)||'Podcast',host:podcastHost(value.dj),mainSongId:identifier(value.mainSong?.id)};}
function requiredList(value){if(!Array.isArray(value))problem('INVALID_RESPONSE');return value;}
function mapped(list,project){return array(list).map(value=>{try{return project(value);}catch(_){return null;}}).filter(Boolean);}
function podcastPage(body,p,subscribed=false){const rows=requiredList(subscribed?body.djRadios:body.djRadios||body.radios||body.data),total=integer(body.count||body.total,integer(p.offset)+rows.length),more=body.hasMore??body.more??integer(p.offset)+rows.length<total;if(more&&!rows.length)problem('INVALID_RESPONSE');return {podcasts:mapped(rows,podcastData),hasMore:!!more,totalCount:total,fetchedCount:rows.length};}
function createdPodcastData(row){
 const creatorId=identifier(row.creatorId);
 return podcastData({id:row.voiceListId,name:row.voiceListName,picUrl:row.coverUrl,desc:row.desc,
  categoryId:row.categoryId,category:row.categoryName,secondCategory:row.secondCategoryName,
  programCount:row.voiceCount,subCount:row.subCount,playCount:row.playCount,radioFeeType:row.fee,privacy:row.privacy,
  dj:creatorId?{userId:creatorId,nickname:row.userName,avatarUrl:row.avatarUrl}:null});
}
function createdPodcastCursor(cursor){
 if(cursor==null)return {};
 if(typeof cursor!=='string'||cursor.length>100)problem('INVALID_RESPONSE');
 const values=parseJson(cursor,null);
 if(!Array.isArray(values)||values.length!==3)problem('INVALID_RESPONSE');
 const [lastPodcastId,lastProgramCreateTime,createTime]=values;
 return {lastPodcastId:id(lastPodcastId),
  ...(lastProgramCreateTime==null?{}:{lastProgramCreateTime:requiredNumber(lastProgramCreateTime)}),
  ...(createTime==null?{}:{createTime:requiredNumber(createTime)})};
}
function createdPodcastPage(body,cursor){
 const data=object(body.data),hasMore=data.hasMore===true;
 const rows=requiredList(data.data??(!hasMore&&data.count===0?[]:null));
 let nextCursor=null;
 if(hasMore){
  const last=object(rows.at(-1));
  nextCursor=JSON.stringify([id(last.voiceListId),
   last.lastProgramCreateTime==null?null:requiredNumber(last.lastProgramCreateTime),
   last.createTime==null?null:requiredNumber(last.createTime)]);
  if(nextCursor===cursor)problem('INVALID_RESPONSE');
 }
 return {podcasts:mapped(rows,createdPodcastData),hasMore,totalCount:integer(data.count,rows.length),
  fetchedCount:rows.length,nextCursor};
}
function programPage(body,p){const rows=requiredList(body.programs),total=integer(body.count,integer(p.offset)+rows.length),more=body.more??integer(p.offset)+rows.length<total;if(more&&!rows.length)problem('INVALID_RESPONSE');return {programs:mapped(rows,programData),hasMore:!!more,totalCount:total,fetchedCount:rows.length};}
function cloudPage(body,p){const rows=requiredList(body.data),next=integer(p.offset)+rows.length,count=integer(body.count,next),more=body.hasMore??next<count;if(more&&!rows.length)problem('INVALID_RESPONSE');return {songs:mapped(rows,value=>{const song=object(value.simpleSong),album=object(song.al||song.album);return {id:id(value.songId||song.id),name:text(value.songName||song.name)||'Unknown song',artist:text(value.artist)||artistNames(song.ar||song.artists).map(v=>v.name).join(' / '),album:text(value.album||album.name)||'Unknown album',coverUrl:artwork(album.picUrl)||null,durationMs:integer(song.dt||song.duration),fileSize:integer(value.fileSize,0,0,Number.MAX_SAFE_INTEGER),bitrate:integer(value.bitrate),addTime:integer(value.addTime,0,0,Number.MAX_SAFE_INTEGER)};}),count,usedSize:integer(body.size,0,0,Number.MAX_SAFE_INTEGER),maxSize:integer(body.maxSize,0,0,Number.MAX_SAFE_INTEGER),hasMore:!!more,nextOffset:next};}
function nonnegative(value){if(value==null||typeof value==='boolean'||typeof value==='object'||typeof value==='string'&&!/^[0-9]+$/.test(value))return null;const number=Number(value);return Number.isSafeInteger(number)&&number>=0?number:null;}
function requiredNumber(value){const number=nonnegative(value);if(number==null)problem('INVALID_RESPONSE');return number;}
function statsData(body){if(!body.data||typeof body.data!=='object'||Array.isArray(body.data))problem('INVALID_RESPONSE');return body.data;}
function statsYears(body){const data=statsData(body);if(!has(data,'yearItems'))return [];const rows=requiredList(data.yearItems),years=rows.map(value=>{const year=requiredNumber(value.year);if(year<1||year>9999)problem('INVALID_RESPONSE');return {year,totalSeconds:requiredNumber(value.playDuration),songCount:nonnegative(value.playNum)};});return [...new Map(years.map(value=>[value.year,value])).values()].sort((a,b)=>b.year-a.year);}
function statsReport(body,p){const data=statsData(body),block=object(data.listenTimeDistributionBlock),start=requiredNumber(data.startTime),end=requiredNumber(data.endTime),days=requiredNumber(block.listenDays),totalMinutes=requiredNumber(block.playDuration);if(!start||end<start||days>366)problem('INVALID_RESPONSE');const bins=requiredList(block.durationDetails).map(value=>{const period=text(value.period);if(!/^\d{4}-\d{2}-\d{2}$/.test(period)||!Number.isFinite(Date.parse(period+'T00:00:00Z'))||new Date(period+'T00:00:00Z').toISOString().slice(0,10)!==period)problem('INVALID_RESPONSE');const duration=requiredNumber(value.duration)+(value.podcastDuration==null?0:requiredNumber(value.podcastDuration))+(value.audiobookDuration==null?0:requiredNumber(value.audiobookDuration));if(!Number.isSafeInteger(duration))problem('INVALID_RESPONSE');return {period,durationMinutes:duration};}).sort((a,b)=>a.period.localeCompare(b.period));if(new Set(bins.map(v=>v.period)).size!==bins.length)problem('INVALID_RESPONSE');const types={lateSleep:'LateSleep',earlySleep:'EarlySleep',durationDiffPositive:'DurationIncrease',durationDiffNegative:'DurationDecrease',maxPlayUserLikeChannel:'LikedSongsPercent',maxPlayRcmdChannel:'RecommendedSongsPercent'};return {period:String(p.period||'Week').toLowerCase()==='month'?'Month':'Week',startTimeMs:start,endTimeMs:end,totalMinutes,listenedDays:days,bins,isCurrent:!p.endTimeMs,sections:array(block.sections).filter(v=>has(types,v.type)&&nonnegative(v.value)!=null&&(!/Channel$/.test(v.type)||Number(v.value)<=100)).map(v=>({type:types[v.type],value:requiredNumber(v.value)}))};}
const FEATURE_ARTWORK_KEYS=new Set(['avatarUrl','backgroundUrl','coverUrl','picUrl','artworkUrl','avatarBadgeUrl','imageUrl']);
function publicIdentities(value,key=''){
 if(Array.isArray(value))return value.map(entry=>publicIdentities(entry,key));
 if(value&&typeof value==='object'){
  const result={};
  for(const [name,entry]of Object.entries(value))result[name]=publicIdentities(entry,name);
  return result;
 }
 if(typeof value==='string'&&FEATURE_ARTWORK_KEYS.has(key))return artwork(value);
 return /(?:^id$|Id$|Ids$|^uid$|^userid$|^threadId$)/.test(key)&&value!=null&&(typeof value==='number'||typeof value==='string')?String(value):value;
}
function uniqueText(values){return [...new Set(values.map(value=>text(value,10000).trim()).filter(Boolean))];}
function uiMain(ui){return nullableText(ui?.mainTitle?.title);}
function uiSubs(ui){const many=array(ui?.subTitles).map(v=>v.title);return uniqueText(many.length?many:[ui?.subTitle?.title]);}
function uiTexts(ui){return uniqueText(array(ui?.textLinks).map(v=>v.text));}
function uiDescriptions(ui){return uniqueText(array(ui?.descriptions).map(v=>v.description));}
function uiButtons(ui){return uniqueText(array(ui?.buttons).map(v=>v.text));}
function uiImage(ui){return artwork(array(ui?.images)[0]?.imageUrl)||null;}
function blockResources(block){return array(block.creatives).flatMap(creative=>array(creative.resources));}
function songWikiData(body){if(body.data!=null&&(typeof body.data!=='object'||Array.isArray(body.data)))problem('INVALID_RESPONSE');if(body.data?.blocks!=null&&!Array.isArray(body.data.blocks))problem('INVALID_RESPONSE');const blocks=array(body.data?.blocks),result={memories:[],tagGroups:[],attributes:[],associationGroups:[],reviews:[],similarSongs:[],relatedPlaylists:[],contributionUrl:null};
 blocks.filter(block=>block.code==='SONG_PLAY_ABOUT_MUSIC_MEMORY').flatMap(blockResources).forEach((resource,index)=>{const extension=object(resource.resourceExt||resource.resourceExtInfo);if(String(resource.resourceType).toUpperCase()==='FIRST_LISTEN'&&extension.musicFirstListenDto?.date)result.memories.push({id:'first-listen-'+index,kind:'FirstListen',date:text(extension.musicFirstListenDto.date),playCount:null,durationMinutes:null,text:null});else if(String(resource.resourceType).toUpperCase()==='TOTAL_PLAY'&&extension.musicTotalPlayDto){const total=extension.musicTotalPlayDto;result.memories.push({id:'total-play-'+index,kind:'TotalPlay',date:null,playCount:total.playCount==null?null:integer(total.playCount,0,0,Number.MAX_SAFE_INTEGER),durationMinutes:Number(total.duration)>0?integer(total.duration,0,0,Number.MAX_SAFE_INTEGER):null,text:nullableText(total.text)});}});
 blocks.filter(block=>['SONG_PLAY_ABOUT_SONG_BASIC','SONG_PLAY_ABOUT_MUSIC_SONG_GRADE'].includes(block.code)).forEach((block,blockIndex)=>{for(const [index,creative]of array(block.creatives).entries()){const key=String(block.code)+'-'+blockIndex+'-'+index,ui=object(creative.uiElement),title=uiMain(ui),resources=array(creative.resources),kind=String(creative.creativeType).toLowerCase();if(kind==='songtag'||kind==='songbiztag'){const values=uniqueText(resources.map(r=>uiMain(r.uiElement)).concat(uiTexts(ui)));if(values.length)result.tagGroups.push({id:key,title,values});}else if(kind==='songcomment'){resources.forEach((r,i)=>{const rui=object(r.uiElement),body=uiDescriptions(rui)[0];if(body)result.reviews.push({id:key+'-'+i,attribution:uiMain(rui),body});});}else if(kind==='sheet'){const value=uiButtons(ui)[0]||(resources.length?String(resources.length):null);if(value)result.attributes.push({id:key,title,value});}else{const details=resources.map((r,i)=>{const rui=object(r.uiElement),title=uiMain(rui),subtitle=uniqueText(uiSubs(rui).concat(uiTexts(rui))).join(' · ')||null,body=uiDescriptions(rui).join('\n')||null;return title||subtitle||body?{id:key+'-'+i,title,subtitle,body}:null;}).filter(Boolean);if(details.length)result.associationGroups.push({id:key,title,countText:uiButtons(ui)[0]||null,details});else{const values=uniqueText(uiTexts(ui).concat(uiButtons(ui)));if(values.length)result.attributes.push({id:key,title,value:values.join('、')});}}}
  if(!result.contributionUrl)for(const link of array(block.uiElement?.textLinks)){const url=artwork(link.url);if(/^https:\/\//.test(url)){result.contributionUrl=url;break;}}
 });
 result.similarSongs=mapped(blocks.filter(block=>block.code==='SONG_PLAY_ABOUT_SIMILAR_SONG').flatMap(blockResources).filter(r=>String(r.resourceType).toLowerCase()==='song'),r=>({id:id(r.resourceId),title:nonempty(uiMain(r.uiElement)),artist:uiSubs(r.uiElement).join(' / ')||null,note:uiDescriptions(r.uiElement)[0]||null,artworkUrl:uiImage(r.uiElement)}));
 result.relatedPlaylists=mapped(blocks.filter(block=>block.code==='SONG_PLAY_ABOUT_RELATED_PLAYLIST').flatMap(blockResources).filter(r=>String(r.resourceType).toLowerCase()==='playlist'),r=>({id:id(r.resourceId),title:nonempty(uiMain(r.uiElement)),artworkUrl:uiImage(r.uiElement),playCount:integer((r.resourceExt||r.resourceExtInfo)?.playCount,0,0,Number.MAX_SAFE_INTEGER)}));
 return result;
}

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

// Web sessions report the desktop NCBL play logs (_plv/_pld) to clientlog3.
// The Web weblog endpoint could refresh "recently played" without counting listening time or rank.
// The host's netease.history SDK applies the NCBL v3 envelope to the record passed here.
const PC_NCBL_ENDPOINT = 'https://clientlog3.music.163.com/api/clientlog/encrypt/upload?multiupload=true';
const PC_NCBL_APP_VERSION = '3.1.35';
const PC_NCBL_VERSION_CODE = '205293';
const PC_NCBL_OS_VERSION = 'Microsoft-Windows-10-Professional-build-19045-64bit';
const PC_NCBL_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/';

function pcNcblToken(value, max = 512, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max || /[^\x20-\x7e]/.test(trimmed) || trimmed.includes(';')) return fallback;
  return trimmed;
}

function pcNcblVersion(session, pcCookie) {
  if (!pcCookie) return {version: PC_NCBL_APP_VERSION, versionCode: PC_NCBL_VERSION_CODE};
  const rawAppver = pcNcblToken(token(session, 'appver'), 64);
  const rawCode = pcNcblToken(token(session, 'versioncode'), 32);
  const fourPart = rawAppver.match(/^([0-9]+\.[0-9]+\.[0-9]+)\.([0-9]+)$/);
  if (fourPart) return {version: fourPart[1], versionCode: fourPart[2]};
  const threePart = rawAppver.match(/^([0-9]+\.[0-9]+\.[0-9]+)$/);
  if (threePart) {
    return {
      version: threePart[1],
      versionCode: /^[0-9]+$/.test(rawCode) ? rawCode : PC_NCBL_VERSION_CODE,
    };
  }
  return {version: PC_NCBL_APP_VERSION, versionCode: PC_NCBL_VERSION_CODE};
}

function pcNcblContext(context, state) {
  const session = cookie(context, state.store);
  const musicU = token(session, 'MUSIC_U');
  if (!musicU || musicU.length > 4096 || /[^\x20-\x7e]/.test(musicU)) return null;
  const identity = wireIdentity(context, state.store);
  let nnidTime = Number(identity.nnidTime);
  if (!Number.isSafeInteger(nnidTime) || nnidTime <= 0) {
    nnidTime = Date.now();
    identity.nnidTime = nnidTime;
    state.store.wireIdentity = JSON.stringify(identity);
  }
  const pcCookie = token(session, 'os').toLowerCase() === 'pc';
  const {version, versionCode} = pcNcblVersion(session, pcCookie);
  return {
    app: {
      nsm: pcNcblToken(token(session, 'WEVNSM'), 64, '1.0.0'),
      cid: pcNcblToken(token(session, 'WNMCID'), 128, identity.wnmcid),
      channel: pcCookie ? pcNcblToken(token(session, 'channel'), 64, 'netease') : 'netease',
      version,
      versionCode,
    },
    device: {
      id: pcCookie ? pcNcblToken(token(session, 'deviceId') || token(session, 'sDeviceId'), 256) : '',
      ti: pcNcblToken(token(session, 'NMTID'), 128, identity.nmtid),
      sign: pcCookie ? pcNcblToken(token(session, 'clientSign'), 256) : '',
      model: pcCookie ? pcNcblToken(token(session, 'mode') || token(session, 'mobilename'), 128) : '',
      nnid: pcNcblToken(token(session, '_ntes_nnid'), 128, identity.nuid + ',' + nnidTime),
      nuid: pcNcblToken(token(session, '_ntes_nuid'), 128, identity.nuid),
      csrf: pcNcblToken(token(session, '__csrf'), 128, identity.csrf),
      systemType: 'pc',
      systemVersion: (pcCookie && pcNcblToken(token(session, 'osver'), 128)) || PC_NCBL_OS_VERSION,
    },
    auth: {
      token: musicU,
      sessionId: pcNcblToken(token(session, 'JSESSIONID-WYYY'), 256),
      vipType: pcNcblToken(token(session, 'vipType'), 32),
    },
  };
}

function pcNcblMeta(ctx) {
  return {
    'JSESSIONID-WYYY': ctx.auth.sessionId,
    MUSIC_U: ctx.auth.token,
    NMTID: ctx.device.ti,
    WEVNSM: ctx.app.nsm,
    WNMCID: ctx.app.cid,
    __csrf: ctx.device.csrf,
    _iuqxldmzr_: '33',
    _ntes_nnid: ctx.device.nnid,
    _ntes_nuid: ctx.device.nuid,
    appver: ctx.app.version + '.' + ctx.app.versionCode,
    channel: ctx.app.channel,
    clientSign: ctx.device.sign,
    deviceId: ctx.device.id,
    mode: ctx.device.model,
    ntes_kaola_ad: '1',
    os: ctx.device.systemType,
    osver: ctx.device.systemVersion,
  };
}

function pcNcblCookie(ctx) {
  return [
    'JSESSIONID-WYYY=' + ctx.auth.sessionId,
    'MUSIC_U=' + ctx.auth.token,
    'NMTID=' + ctx.device.ti,
    'WEVNSM=' + ctx.app.nsm,
    'WNMCID=' + ctx.app.cid,
    '__csrf=' + ctx.device.csrf,
    '__remember_me=true',
    '_iuqxldmzr_=33',
    '_ntes_nnid=' + ctx.device.nnid,
    '_ntes_nuid=' + ctx.device.nuid,
    'appver=' + ctx.app.version + '.' + ctx.app.versionCode,
    'channel=' + ctx.app.channel,
    'clientSign=' + ctx.device.sign,
    'deviceId=' + ctx.device.id,
    'mode=' + ctx.device.model,
    'ntes_kaola_ad=1',
    'os=' + ctx.device.systemType,
    'osver=' + ctx.device.systemVersion,
  ].join('; ');
}

function pcSnapshotHistory(context, state) {
  const ctx = pcNcblContext(context, state);
  if (!ctx) return null;
  const p = state.params.parameters;
  const {songId, source, sourceId} = historySource(p);
  return {
    platform: 'pc',
    pcCtx: ctx,
    key: historySessionKey(p),
    musicU: ctx.auth.token,
    songId,
    source,
    sourceId,
    durationMs: pcNcblMs(p.durationMs),
    startedAtMs: integer(p.startedAtMs, 0, 1, Number.MAX_SAFE_INTEGER),
  };
}

function pcNcblMs(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function pcNcblDurationSeconds(snapshot, parameters) {
  const totalMs = pcNcblMs(parameters.durationMs) || pcNcblMs(snapshot.durationMs);
  return totalMs > 0 ? Math.max(1, Math.floor(totalMs / 1000)) : 0;
}

function pcNcblSource(snapshot) {
  const type = ['list', 'album', 'artist', 'track'].includes(snapshot.source) ? snapshot.source : 'track';
  return {id: String(snapshot.sourceId || snapshot.songId), type: 'track', name: type};
}

function pcNcblBuildPlv(ctx, song, source, now) {
  const addRefer = `[F:63][${now}#933#${ctx.app.version}#${ctx.app.versionCode}#c9156c3][e][2][23][cell_pc_songlist_song:2|page_pc_songlist_songflow|page_mine_like_music][${song.id}:song:x:x|:::|${source.id}:list::]`;
  const multiRefers = [
    '[F:26][s][18][_ai]',
    '[F:26][s][12][_ai]',
    `[F:63][${now}#933#${ctx.app.version}#${ctx.app.versionCode}#c9156c3][e][2][8][cell_pc_main_tab_entrance:6|page_pc_main_tab][我喜欢的音乐:spm::|:::]`,
    '[F:26][s][5][_ai]',
    '[F:26][s][0][_ai]',
  ];
  return {
    mode: 'circulation', download: 0, alg: '', status: 'front', id: String(song.id), bitrate: song.bitrate,
    type: 'song', is_listentogether: 0, source: source.name, is_heart: 0, resource_ratio: '',
    resource_time: song.time, musiceffect_id: '', app_mode: 2, bitrate_level: song.level, _addrefer: addRefer,
    _multirefers: multiRefers, vipType: ctx.auth.vipType, fee: 1, file: 4, rightSource: 0, sourceId: source.id,
    sourcetype: source.type, libra_abt: '', channel: ctx.app.channel, curStartChannel: '',
  };
}

function pcNcblBuildPld(ctx, song, source, played, endReason, now) {
  const addRefer = `[F:63][${now}#616#${ctx.app.version}#${ctx.app.versionCode}#c9156c3][e][2][92][btn_pc_cover_play|cell_pc_songlist_song:6|page_pc_songlist_songflow|page_mine_like_music][:::|${song.id}:song:x:x|:::|${source.id}:list::]`;
  const multiRefers = [
    '[F:26][s][87][_ai]', '[F:26][s][81][_ai]', '[F:26][s][75][_ai]', '[F:26][s][69][_ai]', '[F:26][s][63][_ai]',
  ];
  return {
    mode: 'circulation', download: 0, alg: '', status: 'front', id: String(song.id), time: played, type: 'song',
    is_listentogether: 0, source: source.name, is_heart: 0, realtime: played, resource_ratio: '',
    resource_time: song.time, musiceffect_id: '1001', app_mode: 1, lyriceffect: 'default',
    displayMode: 'classic', bitrate: song.bitrate, bitrate_level: song.level, _addrefer: addRefer,
    _multirefers: multiRefers, vipType: ctx.auth.vipType, fee: 8, file: 4, rightSource: 0, sourceId: source.id,
    sourcetype: source.type, end: endReason, libra_abt: '', channel: ctx.app.channel, curStartChannel: '',
  };
}

function pcNcblRecord(snapshot, state) {
  const p = state.params.parameters;
  const start = state.params.action === 'recordPlaybackStart';
  const durationSeconds = pcNcblDurationSeconds(snapshot, p);
  const source = pcNcblSource(snapshot);
  const at = integer(start ? (p.startedAtMs || snapshot.startedAtMs) : p.endedAtMs, Date.now(), 1, Number.MAX_SAFE_INTEGER);
  const ts = Math.floor(at / 1000);
  const rawMs = p.playedDurationMs != null ? pcNcblMs(p.playedDurationMs) : pcNcblMs(p.timeSeconds) * 1000;
  const rawSeconds = Math.floor(rawMs / 1000);
  const played = durationSeconds > 0 ? Math.min(rawSeconds, durationSeconds) : rawSeconds;
  const song = {
    id: snapshot.songId,
    bitrate: 320,
    level: 'exhigh',
    time: durationSeconds > 0 ? durationSeconds : (start ? 0 : played),
  };
  const data = start
    ? pcNcblBuildPlv(snapshot.pcCtx, song, source, at)
    : pcNcblBuildPld(snapshot.pcCtx, song, source, played, text(p.endReason || 'interrupt', 100), at);
  return ts + '\u0001' + (start ? '_plv' : '_pld') + '\u0001' + JSON.stringify(data);
}

function historyPcEncoded(context, state, snapshot, result) {
  if (typeof result?.bodyBase64 !== 'string') {
    state.historyNcbl = {fileAccepted: false};
    return historyWeblog(context, state);
  }
  const encoded = decodeBase64(result.bodyBase64);
  if (encoded.length > 196608) problem('INVALID_RESPONSE');
  const random = secureHex(context, 8);
  const fileName = 'op_' + (10000 + (parseInt(random.slice(0, 6), 16) % 90000)) + '_0_' +
    (1 + parseInt(random.slice(6, 14), 16));
  const boundary = secureHex(context, 9);
  const head = utf8Bytes('--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + fileName +
    '"\r\nContent-Type: multipart/form-data\r\n\r\n');
  const tail = utf8Bytes('\r\n--' + boundary + '--\r\n');
  const ctx = snapshot.pcCtx;
  const request = {
    url: PC_NCBL_ENDPOINT,
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/form-data; boundary=' + boundary,
      Referer: 'https://music.163.com/di',
      'User-Agent': PC_NCBL_USER_AGENT + ctx.app.version,
      'Accept-Language': 'zh-CN,zh;q=0.8',
      Cookie: pcNcblCookie(ctx),
    },
    body: base64Bytes(head.concat(encoded, tail)),
    bodyEncoding: 'base64',
    responseEncoding: 'utf8',
    errorResponse: true,
  };
  return {request, state: {...state, step: 'historyPcNcbl', historyFileName: fileName}};
}

function respondPcNcblHistory(response, state, context) {
  let body = null;
  try {
    if (typeof response.body === 'string' && response.body.length <= 65536) body = parseJSON(response.body);
  } catch (_) {}
  const httpStatus = integer(response.status);
  const rawCode = body?.code == null ? null : Number(body.code);
  const code = Number.isInteger(rawCode) ? rawCode : null;
  const accepted = httpStatus >= 200 && httpStatus < 300;
  const fileAccepted = accepted && code === 200 && array(body?.data?.successfiles).includes(state.historyFileName);
  delete state.store.ncblEnding;
  return done({
    httpAccepted: accepted,
    httpStatus,
    code,
    message: null,
    exceptionType: null,
    failureReason: fileAccepted ? null : response.error || 'UNAVAILABLE',
    endpoint: PC_NCBL_ENDPOINT,
    ncbl: {fileAccepted, httpStatus, businessCode: code, skipped: false},
  }, state, context);
}

function secureHex(context,index=0){const input=String(context.secureRandomBase64||'');if(!/^[A-Za-z0-9+/]+={0,2}$/.test(input)||input.length<44)problem('UNSUPPORTED');const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',bytes=[];let bits=0,buffer=0;for(const char of input){if(char==='=')break;buffer=(buffer<<6)|alphabet.indexOf(char);bits+=6;if(bits>=8){bits-=8;bytes.push((buffer>>>bits)&255);if(bytes.length===16*(index+1))break;}}if(bytes.length<16*(index+1))problem('UNSUPPORTED');return bytes.slice(index*16,index*16+16).map(value=>value.toString(16).padStart(2,'0')).join('');}
function utf8Bytes(value){const output=[];for(const char of value){const cp=char.codePointAt(0);if(cp<128)output.push(cp);else if(cp<2048)output.push(192|cp>>6,128|cp&63);else if(cp<65536)output.push(224|cp>>12,128|cp>>6&63,128|cp&63);else output.push(240|cp>>18,128|cp>>12&63,128|cp>>6&63,128|cp&63);}return output;}
function md5(value){const bytes=utf8Bytes(value),length=bytes.length*8;bytes.push(128);while(bytes.length%64!==56)bytes.push(0);for(let i=0;i<8;i++)bytes.push(i<4?(length>>>i*8)&255:Math.floor(length/4294967296)>>>((i-4)*8)&255);let h=[0x67452301,0xefcdab89,0x98badcfe,0x10325476];const shifts=[[7,12,17,22],[5,9,14,20],[4,11,16,23],[6,10,15,21]];for(let base=0;base<bytes.length;base+=64){const words=[];for(let i=0;i<16;i++)words.push(bytes[base+i*4]|bytes[base+i*4+1]<<8|bytes[base+i*4+2]<<16|bytes[base+i*4+3]<<24);let[a,b,c,d]=h;for(let i=0;i<64;i++){let f,g;if(i<16){f=b&c|~b&d;g=i;}else if(i<32){f=d&b|~d&c;g=(5*i+1)%16;}else if(i<48){f=b^c^d;g=(3*i+5)%16;}else{f=c^(b|~d);g=7*i%16;}const x=(a+f+words[g]+Math.floor(Math.abs(Math.sin(i+1))*4294967296))|0,shift=shifts[i>>4][i%4],next=(b+((x<<shift)|(x>>>(32-shift))))|0;a=d;d=c;c=b;b=next;}h=[(h[0]+a)|0,(h[1]+b)|0,(h[2]+c)|0,(h[3]+d)|0];}return h.flatMap(value=>[0,8,16,24].map(shift=>(value>>>shift&255).toString(16).padStart(2,'0'))).join('');}
function planKey(feature,action){return 'pending:'+feature+':'+action+':';}
const MOBILE_LOGIN_ACTIONS=new Set(['requestMobileSmsCode','loginWithMobileSms','loginWithMobilePassword','loginWithUpSms']);
function isMobileLogin(params){return params.feature==='login'&&MOBILE_LOGIN_ACTIONS.has(params.action);}
function hostEffect(context,state,type,parameters,phase){
 const {feature,action}=state.params;
 // The executor keeps mobile login continuations, including one-time credentials, in memory.
 const continuation=persistPlan(planKey(feature,action),context,state,{phase},isMobileLogin(state.params)||context.readOnlyStorage===true);
 return done({hostEffect:{type,parameters},continuation},state,context);
}
function resumeEffect(params,context){
 const f=featureParams(params),continuation=object(f.parameters.$continuation);
 if(!Object.keys(continuation).length)return null;
 const phoneBinding=f.feature==='security'&&PHONE_BINDING_ACTIONS.has(f.action);
 const state=continuationState(context,continuation,planKey(f.feature,f.action),phoneBinding||isMobileLogin(f)||context.readOnlyStorage===true);
 const now=Date.now();
 if(state.nonce!==continuation.state?.nonce||state.expiresAt<now||state.params?.feature!==f.feature||state.params?.action!==f.action)problem('UNAVAILABLE');
 if(phoneBinding){
  const allowedSteps=f.action==='beginPhoneBinding'?['status','safecheck','replaceCheck']:
   f.action==='sendPhoneBindingCode'?['send']:['submit'];
  if(state.phase!=='phoneBindingSecurity'||!allowedSteps.includes(state.phoneBindingStep)||state.expiresAt>now+300000)problem('INVALID_RESPONSE');
 }else if(state.phase==='phoneBindingSecurity')problem('INVALID_RESPONSE');
 state.segmentRequests=0;
 const effect=object(continuation.effect);
 if(effect.ok!==true&&state.phase==='historyEncoded'&&effect.code!=='CANCELLED'){
  state.historyNcbl={fileAccepted:false,error:text(effect.code,100)};
  return historyWeblog(context,state);
 }
 if(effect.ok!==true){
  if(state.phase==='historyEncoded')delete state.store.ncblEnding;
  const result={status:effect.code==='CANCELLED'?'cancelled':'failed',code:text(effect.code||'UNAVAILABLE',100)};
  return phoneBinding?{result}:done(result,state,context);
 }
 return phoneBinding?resumePhoneBindingSecurity(context,state,effect.result,f.parameters):resumeFeatureEffect(state,effect.result,context);
}
const URS_PRIMARY_HOST='sdk.reg.163.com';
const URS_FALLBACK_HOST='sdk2.reg.163.com';
function sanitizedUiText(value,max=240){
 if(typeof value!=='string')return '';
 return value.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu,' ').trim().slice(0,max).replace(/[\uD800-\uDBFF]$/,'').trimEnd();
}
function sanitizedServiceMessage(body){
 for(const value of [body.message,body.msg]){
  const message=sanitizedUiText(value,240);
  if(message)return message;
 }
 return '';
}
function rejectLogin(apiCode,message,state,context,clearToken=false){
 let storage=failedFeaturePlanStorage(context,state.params,state.nonce);
 if(clearToken&&(storage||context.storage?.ursLoginToken||context.storage?.pendingPhoneReuse)){
  if(!storage&&context.readOnlyStorage!==true)storage=newStore(context);
  if(storage){delete storage.ursLoginToken;delete storage.pendingPhoneReuse;}
 }
 return {result:{status:'rejected',message,...(apiCode===8821?{captchaRequired:true}:{})},...(storage?{storage}:{}),diagnostic:{reason:'api-error',apiCode}};
}
function normalizePhone(p){const phone=text(p.phone,21).trim(),countryCode=text(p.countryCode||'86',5).trim().replace(/^\+/,'');if(!/^[0-9]{5,20}$/.test(phone)||!/^[0-9]{1,4}$/.test(countryCode))problem('INVALID_RESPONSE');return {phone,countryCode,username:countryCode==='86'?phone:countryCode+'-'+phone};}
function ursRequest(path,parameters,body,context,state,host=state.ursPreferredHost||URS_PRIMARY_HOST){
 if(integer(state.segmentRequests)>=4){
  return hostEffect(context,{...state,nextUrs:{path,parameters,body,host}},'source.continue',{},'ursContinue');
 }
 const appId=state.store.ursAppId||'',installation=state.store.ursInstallationId||(state.store.ursInstallationId=secureHex(context));
 const requestParameters={appId,product:'music',platform:'android',version:'1.6.12',uniqueId:installation,time:Date.now(),reqId:secureHex(context,1),...parameters};
 return {
  request:{sdk:'netease.urs',url:'https://'+host+path,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({parameters:requestParameters,body:{utid:appId,rtid:secureHex(context,2),...body}}),responseEncoding:'utf8',errorResponse:true},
  state:{...state,step:'urs',ursHost:host,ursPath:path,ursParameters:parameters,ursBody:body,segmentRequests:integer(state.segmentRequests)+1}
 };
}
function startMobileLogin(params,context,state){const f=featureParams(params),s=state||{params:f,store:newStore(context)},p=f.parameters,account=normalizePhone(p);s.account=account;delete s.store.pendingPhoneReuse;if(!s.store.ursAppId&&context.config?.ursAppId)s.store.ursAppId=text(context.config.ursAppId,1000);if(f.action==='loginWithMobilePassword'){if(!s.passwordMd5)s.passwordMd5=md5(nonempty(p.password,1000));delete s.params.parameters.password;}if(!s.store.ursAppId)return ursRequest('/uns/sdk/app/v1/ini',{},{sdv:{}},context,{...s,ursPhase:'initialize'});return continueUrs(context,s);}
function continueUrs(context,state){
 const action=state.verifyUpSms?'loginWithUpSms':state.params.action,p=state.params.parameters,username=state.account.username;
 const base={...state,puzzleAttempts:0};
 if(action==='loginWithMobilePassword')return hostEffect(context,base,'sdk.call',{name:'netease.securityHeaders',arguments:{}},'mobileSecurity');
 if(action==='requestMobileSmsCode')return ursRequest('/uns/sdk/login/mob/sms/v1/send',{username},{...(base.captcha?{cp:base.captcha}:{})},context,{...base,ursPhase:'send'});
 if(action==='loginWithMobileSms'){if(!/^[0-9]{4,8}$/.test(String(p.code||p.captcha||'')))problem('INVALID_RESPONSE');return ursRequest('/uns/sdk/login/mob/sms/v1/login',{username,smsCode:String(p.code||p.captcha)},{...(base.captcha?{cp:base.captcha}:{})},context,{...base,ursPhase:'verify'});}
 if(action==='loginWithUpSms'){const challenge=parseJson(base.store.ursUpSmsChallenge,null);if(!challenge||challenge.appId!==base.store.ursAppId||challenge.installationId!==base.store.ursInstallationId||challenge.username!==username||challenge.expiresAt<Date.now())problem('UNAVAILABLE');return ursRequest('/uns/sdk/login/mob/sms/v1/check',{username,upMsg:challenge.content},{...(base.captcha?{cp:base.captcha}:{})},context,{...base,ursPhase:'verify'});}
 problem('UNSUPPORTED');
}
function parseUrs(response,state,context){
 if(response.status===0&&response.error)problem(response.error==='TIMEOUT'?'TIMEOUT':'NETWORK');
 if(response.status<200||response.status>=300)problem('NETWORK');
 let body;
 try{body=parseJSON(response.body);}catch(_){problem('INVALID_RESPONSE','invalid-json');}
 if(!body||typeof body!=='object'||Array.isArray(body))problem('INVALID_RESPONSE','invalid-envelope');
 const code=Number(body.code??body.result);
 if(!Number.isInteger(code))problem('INVALID_RESPONSE','invalid-api-code');
 return {code,data:object(body.data),message:sanitizedServiceMessage(body)};
}
function respondUrs(response,state,context){
 const transportFailure=(response.status===0&&!!response.error)||response.status<200||response.status>=300;
 if(transportFailure){
  if(state.ursHost!==URS_FALLBACK_HOST){
   return ursRequest(state.ursPath,state.ursParameters,state.ursBody,context,state,URS_FALLBACK_HOST);
  }
  problem(response.error==='TIMEOUT'?'TIMEOUT':'NETWORK');
 }
 if(state.ursHost===URS_FALLBACK_HOST)state.ursPreferredHost=URS_FALLBACK_HOST;
 const result=parseUrs(response,state,context),data=result.data;
 if(result.code===12025&&!state.reinitialized&&!state.verifyUpSms&&state.params.action!=='loginWithUpSms'){
  delete state.store.ursAppId;delete state.captcha;delete state.puzzlePending;
  return ursRequest('/uns/sdk/app/v1/ini',{},{sdv:{}},context,{...state,reinitialized:true,puzzleAttempts:0,captchaAttempts:0,ursPhase:'initialize'});
 }
 if(result.code===12056&&state.ursPhase!=='puzzleQuery'&&integer(state.puzzleAttempts)<2){
  const nextState={...state,puzzleAttempts:integer(state.puzzleAttempts)+1};
  if(Array.isArray(data.compQues)&&data.compQues.length>0){
   return hostEffect(context,nextState,'sdk.call',{name:'netease.ursPuzzle',arguments:{data}},'ursPuzzle');
  }
  const pending={path:state.ursPath,parameters:state.ursParameters,body:state.ursBody,phase:state.ursPhase};
  const compId=text(data.sid||data.compId,256);
  return ursRequest('/uns/sdk/comp/v1/qy',compId?{compId}:{},{},context,{...nextState,puzzlePending:pending,ursPhase:'puzzleQuery'});
 }
 if(result.code===12010&&(state.ursPhase==='send'||state.ursPhase==='verify')&&integer(state.captchaAttempts)<2){
  return hostEffect(context,{...state,captchaAttempts:integer(state.captchaAttempts)+1},'sdk.call',{name:'netease.ursCaptcha',arguments:{captchaType:text(data.captchaType)}},'ursCaptcha');
 }
 if(result.code===12020||result.code===200&&data.needUpMessage){
  delete state.captcha;
  const destination=nonempty(data.upCode,64),content=nonempty(data.upMessage,1000);
  state.store.ursUpSmsChallenge=JSON.stringify({appId:state.store.ursAppId,installationId:state.store.ursInstallationId,username:state.account.username,destination,content,expiresAt:Date.now()+300000});
  return hostEffect(context,state,'sms.compose',{destination,body:content},'ursUpSms');
 }
 if(result.code!==200){
  if(![12025,12056,12010].includes(result.code)&&result.message){
   return rejectLogin(result.code,result.message,state,context);
  }
  problem(result.code===12022||result.code===12025?'AUTH_EXPIRED':'UNAVAILABLE','api-error',result.code);
 }
 if(state.ursPhase==='puzzleQuery'){
  const pending=state.puzzlePending;delete state.puzzlePending;
  if(!pending||!Array.isArray(data.compQues)||!data.compQues.length)problem('UNAVAILABLE','api-error',12056);
  return hostEffect(context,{...state,ursPath:pending.path,ursParameters:pending.parameters,ursBody:pending.body,ursPhase:pending.phase},'sdk.call',{name:'netease.ursPuzzle',arguments:{data}},'ursPuzzle');
 }
 if(state.ursPhase==='initialize'){state.store.ursAppId=nonempty(data.appId,1000);return continueUrs(context,state);}
 if(state.ursPhase==='send')return done({status:'sent'},state,context);
 state.ursLoginToken=nonempty(data.token,16000);
 return hostEffect(context,state,'sdk.call',{name:'netease.securityHeaders',arguments:{}},'mobileSecurity');
}
function phoneReuseHeaders(reuse){
 return {
  'Cookie':reuse.cookies,
  'X-Netease-Eapi-Profile':'android',
  ...(reuse.nmcid?{'X-Netease-NMCID':reuse.nmcid}:{}),
  ...(reuse.nmdi?{'X-Netease-NMDI':reuse.nmdi}:{}),
  ...(reuse.nmtid?{'X-Netease-NMTID':reuse.nmtid}:{}),
  ...(reuse.ursAppId?{'X-Netease-URS-App-Id':reuse.ursAppId}:{}),
 };
}
function beginPhoneReuse(response,body,state,context){
 const message=sanitizedServiceMessage(body)||'请确认是否本人账号';
 const updates=responseCookies(response),musicTu=updates.get('MUSIC_TU')||text(body.MUSIC_TU,4096).trim();
 if(!musicTu||/[\r\n;\s]/.test(musicTu))return rejectLogin(8860,message,state,context,true);
 const reuseCookies=new Map();
 for(const [key,value]of updates){if(key!=='MUSIC_U'&&value)reuseCookies.set(key,value);}
 if(!reuseCookies.has('MUSIC_TU'))reuseCookies.set('MUSIC_TU',musicTu);
 if(!reuseCookies.has('__csrf')&&state.loginCsrf)reuseCookies.set('__csrf',state.loginCsrf);
 const proof=object(state.security),sec=object(proof.securityCookies);
 const reuse={
  id:secureHex(context),
  cookies:cookieString(reuseCookies),
  musicTu,
  nmcid:text(sec.nmcid,256),
  nmdi:text(sec.nmdi,1024),
  nmtid:text(sec.nmtid,256),
  ursAppId:text(state.store.ursAppId||context.config?.ursAppId,1000),
  message,
  expiresAt:Date.now()+300000
 };
 return request('/api/login/cellphone/twice/used/user/get',{},context,{...state,step:'phoneReuseInfo',phoneReuse:reuse},'eapi',{headers:phoneReuseHeaders(reuse)});
}
function startConfirmPhoneReuse(params,context,state){
 const f=featureParams(params),s=state||{params:f,store:newStore(context)};
 const challengeId=nonempty(f.parameters.challengeId,256);
 const pending=parseJson(s.store.pendingPhoneReuse,null);
 if(!pending||pending.id!==challengeId||typeof pending.musicTu!=='string'||!pending.musicTu||typeof pending.cookies!=='string'||!pending.cookies||!Number.isSafeInteger(pending.expiresAt)||pending.expiresAt<=Date.now()){
  delete s.store.pendingPhoneReuse;
  problem('AUTH_EXPIRED');
 }
 delete s.store.pendingPhoneReuse;
 return request('/api/login/cellphone/twice/used/confirm',{},context,{...s,step:'phoneReuseConfirm'},'eapi',{headers:phoneReuseHeaders(pending)});
}
function cancelPhoneReuse(params,context,state){
 const f=featureParams(params),s=state||{params:f,store:newStore(context)};
 const challengeId=text(f.parameters.challengeId,256);
 const pending=parseJson(s.store.pendingPhoneReuse,null);
 if(!challengeId||pending?.id===challengeId)delete s.store.pendingPhoneReuse;
 return done(true,s,context);
}
function mobileFinal(context,state,security){
 const proof=object(security);
 if(!proof.checkToken||!proof.headerAntiCheatToken||!proof.ydDeviceToken||!proof.deviceId)problem('UNAVAILABLE');
 const body=state.passwordMd5?{phone:state.account.phone,countrycode:state.account.countryCode,password:state.passwordMd5,secureCaptcha:''}:{ursToken:nonempty(state.ursLoginToken,16000)};
 delete state.ursLoginToken;
 const appId=state.store.ursAppId||context.config?.ursAppId;
 if(!appId)problem('UNAVAILABLE');
 return request('/api/login/cellphone',{...body,nonce:secureHex(context),checkToken:proof.checkToken},context,{...state,step:'mobileFinal'},'eapi',{headers:{'Cookie':'','X-Netease-Anti-Cheat-Token':String(proof.headerAntiCheatToken),'X-Netease-Yd-Device-Token':String(proof.ydDeviceToken),'X-Netease-Login-Chain-Id':'v1_'+proof.deviceId+'_android_login_'+Date.now(),'X-Netease-NMCID':text(proof.securityCookies?.nmcid),'X-Netease-NMDI':text(proof.securityCookies?.nmdi),'X-Netease-NMTID':text(proof.securityCookies?.nmtid),'X-Netease-Without-Account':'true','X-Netease-URS-App-Id':String(appId)}});
}
function resumeFeatureEffect(state,result,context){switch(state.phase){
 case 'historyEncoded':try{return historyEncoded(context,state,result);}catch(_){state.historyNcbl={fileAccepted:false,error:'INVALID_RESPONSE'};return historyWeblog(context,state);}
 case 'webPage':if(result?.loginRequested===true)return done({status:'login_required'},state,context);if(typeof result?.cookie==='string'&&result.cookie.trim())state.store.cookie=result.cookie;return done({status:'closed'},state,context);
 case 'requestContinue':{const pending=state.nextRequest;delete state.nextRequest;return request(pending.path,pending.body,context,state,pending.mode,pending.extra);}
 case 'ursContinue':{const pending=state.nextUrs;delete state.nextUrs;return ursRequest(pending.path,pending.parameters,pending.body,context,state,pending.host);}
 case 'securitySummary':state.summaryRequests=0;return nextSecuritySummary(context,state);
 case 'musicianSecurity':state.security=object(result);if(!state.security.checkToken||!state.security.headerAntiCheatToken)problem('UNAVAILABLE');return request('/api/nmusician/workbench/common/user/authentication',{checkToken:state.security.checkToken},context,{...state,step:'musicianAuthentication'},'eapi',{headers:{'X-Netease-Anti-Cheat-Token':String(state.security.headerAntiCheatToken)}});
 case 'mobileSecurity':state.security=object(result);return prepareDevice(context,state,'mobile');
 case 'qrSecurity':state.security=object(result);return prepareDevice(context,state,'qr');
 case 'qrScanned':{const raw=typeof result==='string'?result:result?.value||result?.text;const match=String(raw||'').match(/(?:^|[?&#])(?:codekey|key|unikey)=([^&#\s]+)/i);state.qrKey=match?decodeURIComponent(match[1]):nonempty(raw,2048);return hostEffect(context,state,'sdk.call',{name:'netease.securityHeaders',arguments:{}},'qrSecurity');}
 case 'ursCaptcha':state.captcha=typeof result==='string'?result:nonempty(result?.validation||result?.token,20000);return continueUrs(context,state);
 case 'ursPuzzle':{const answer=object(result);if(!answer.id||!answer.question||!answer.values)problem('INVALID_RESPONSE');const nextParameters={...object(state.ursParameters)};delete nextParameters.compId;delete nextParameters.compQues;delete nextParameters.compAns;return ursRequest(state.ursPath,{...nextParameters,compId:answer.id,compQues:answer.question,compAns:JSON.stringify(answer.values)},state.ursBody,context,state);}
 case 'ursUpSms':if(result?.status==='retry'){delete state.store.ursUpSmsChallenge;state.verifyUpSms=false;delete state.captcha;state.puzzleAttempts=0;state.captchaAttempts=0;return ursRequest('/uns/sdk/login/mob/sms/v1/send',{username:state.account.username},{},context,{...state,ursPhase:'send'});}if(result?.status&&result.status!=='sent')problem('INVALID_RESPONSE');state.verifyUpSms=true;return continueUrs(context,state);
 case 'webAuth':{const value=typeof result==='string'?result:result?.cookie||result?.cookies;if(typeof value!=='string')problem('INVALID_RESPONSE');installWebCookie(context,state.store,value);return request('/api/nuser/account/get',{},context,{...state,step:'webAuthAccount'},'eapi');}
 case 'cloudPicked':return cloudUploadStart(context,state,result);
 case 'cloudUploaded':{if(integer(result?.status,0,200,299)===0)problem('NETWORK');const receipt=parseJson(result.body,{});if(Number(receipt.offset)!==state.file.size)problem('INVALID_RESPONSE');return cloudInfo(context,state);}
 default:problem('UNSUPPORTED');
}}
const CLOUD_BUCKET='jd-musicrep-privatecloud-audio-public';
const CLOUD_UPLOAD_HOSTS=new Set(['nosup-jd1.127.net']);
function cloudUploadStart(context,state,provided){const f=object(provided),p=state.params.parameters,size=integer(f.size,0,1,Number.MAX_SAFE_INTEGER);if(!size||!/^[a-fA-F0-9]{32}$/.test(String(f.md5||'')))problem('INVALID_RESPONSE');const fileName=nonempty(f.fileName,1000).split(/[\\/]/).at(-1),extension=text(f.extension||fileName.split('.').at(-1),10).toLowerCase();if(!['mp3','flac','m4a','aac','wav','ogg','aiff','ape','wma'].includes(extension))problem('UNSUPPORTED');state.file={handle:nonempty(f.handle,2048),fileName,size,md5:String(f.md5).toLowerCase(),extension,stem:fileName.replace(/\.[^.]+$/,''),song:text(p.song||f.title||f.metadata?.title||fileName.replace(/\.[^.]+$/,'')),album:text(p.album||f.album||f.metadata?.album),artist:text(p.artist||f.artist||f.metadata?.artist)};return request('/api/cloud/upload/check',{bitrate:'999000',ext:'',length:size,md5:state.file.md5,songId:'0',version:1},context,{...state,step:'cloudUploadCheck'},'eapi');}
function cloudTokenFields(file,binary){return {bucket:binary?CLOUD_BUCKET:'',ext:file.extension,filename:file.stem,local:false,nos_product:3,type:'audio',md5:file.md5};}
function cloudInfo(context,state){const file=state.file;return request('/api/upload/cloud/info/v2',{md5:file.md5,songid:identifier(state.cloudCheck.songId)||'0',filename:file.fileName,song:file.song,album:file.album,artist:file.artist,bitrate:'999000',resourceId:nonempty(state.metadataToken.resourceId,2048)},context,{...state,step:'cloudUploadInfo'},'eapi');}
function respondCloudUpload(response,state,context){if(state.step==='cloudUploadHosts'){if(response.status<200||response.status>=300)problem('NETWORK');const list=requiredList(parseJSON(response.body).upload),url=list.map(String).map(value=>value.replace(/^http:/,'https:')).find(value=>{const match=value.match(/^https:\/\/([^/:?#]+)\/?$/);return match&&CLOUD_UPLOAD_HOSTS.has(match[1]);});if(!url)problem('UNAVAILABLE');const objectKey=encodeURIComponent(nonempty(state.binaryToken.objectKey,8192)),uploadUrl=url.replace(/\/$/,'')+'/'+CLOUD_BUCKET+'/'+objectKey+'?offset=0&complete=true&version=1.0';return hostEffect(context,state,'files.upload',{handle:state.file.handle,url:uploadUrl,method:'POST',headers:{'x-nos-token':nonempty(state.binaryToken.token,16000),'Content-MD5':state.file.md5},offset:0,length:state.file.size},'cloudUploaded');}
 const body=parseResponse(response,state,context);
 switch(state.step){
  case 'cloudUploadCheck':state.cloudCheck=body;return request('/api/nos/token/alloc',cloudTokenFields(state.file,false),context,{...state,step:'cloudUploadMetadataToken'},'eapi');
  case 'cloudUploadMetadataToken':state.metadataToken=object(body.result);if(!state.metadataToken.resourceId)problem('INVALID_RESPONSE');if(state.cloudCheck.needUpload!==true)return cloudInfo(context,state);return request('/api/nos/token/alloc',cloudTokenFields(state.file,true),context,{...state,step:'cloudUploadBinaryToken'},'weapi');
  case 'cloudUploadBinaryToken':state.binaryToken=object(body.result);if(!state.binaryToken.objectKey||!state.binaryToken.token)problem('INVALID_RESPONSE');return {request:{url:'https://wanproxy.127.net/lbs?version=1.0&bucketname='+CLOUD_BUCKET,method:'GET',headers:{Accept:'application/json'},responseEncoding:'utf8'},state:{...state,step:'cloudUploadHosts'}};
  case 'cloudUploadInfo':return request('/api/cloud/pub/v2',{songid:id(body.songId)},context,{...state,step:'cloudUploadPublished',publishedSongId:id(body.songId)},'eapi');
  case 'cloudUploadPublished':if(Number(body.code)!==200)problem('INVALID_RESPONSE');delete state.file;delete state.binaryToken;delete state.metadataToken;return done({status:'completed',songId:state.publishedSongId},state,context);
  default:problem('INVALID_RESPONSE');
 }
}
function nextSecuritySummary(context,state){const steps=['phone','protection','devices','bindings'],part=steps[state.summaryIndex||0];if(!part)return done(state.summary,state,context);const routes={phone:['/api/user/binding/cellphone',{},'weapi'],protection:['/api/usersafe/loginprotect/status/get',{},'eapi'],devices:['/api/middle/user/device/list',{status:'',excStatus:'9'},'eapi'],bindings:['/api/user/bindings/'+state.uid,{},'eapi']};const[path,fields,mode]=routes[part];if(state.summaryRequests>=4)return hostEffect(context,state,'source.continue',{},'securitySummary');return request(path,fields,context,{...state,step:'securitySummary',summaryPart:part,summaryRequests:(state.summaryRequests||0)+1},mode);}
function startSecuritySummary(context,state){state.summary={phone:null,phoneBound:false,protectionEnabled:null,deviceCount:null,bindings:null,errors:[]};state.summaryIndex=0;state.summaryRequests=0;const uid=state.uid||knownUid(context);if(uid){state.uid=uid;return nextSecuritySummary(context,state);}return request('/api/nuser/account/get',{},context,{...state,step:'securitySummaryAccount',summaryRequests:1},'eapi');}
function respondSecuritySummary(response,state,context){if(state.step==='securitySummaryAccount'){const body=parseResponse(response,state,context);parseAccount(body,state,context);return nextSecuritySummary(context,state);}let body;try{body=parseResponse(response,state,context);}catch(_){state.summary.errors.push(state.summaryPart+' unavailable');}if(body){if(state.summaryPart==='phone'){state.summary.phone=nullableText(body.data?.number);state.summary.phoneBound=body.data?.bind===true;}else if(state.summaryPart==='protection')state.summary.protectionEnabled=body.data===true;else if(state.summaryPart==='devices')state.summary.deviceCount=requiredList(body.data?.userDeviceList).length;else if(state.summaryPart==='bindings')state.summary.bindings=requiredList(body.bindings||body.data?.bindings).map(v=>{const info=parseJson(v.tokenJsonStr,{});return {type:integer(v.type),bound:true,displayName:text(info.nickname||info.screen_name||info.name)};});}state.summaryIndex++;return nextSecuritySummary(context,state);}

function prepareDevice(context,state,after){const proof=object(state.security);if(!proof.checkToken||!proof.headerAntiCheatToken||!proof.ydDeviceToken||!proof.deviceId)problem('UNAVAILABLE');state.store.deviceId=String(proof.deviceId);if(proof.sDeviceId)state.store.sDeviceId=String(proof.sDeviceId);if(state.store.sDeviceId)return after==='mobile'?mobileFinal(context,state,proof):qrSubmit(context,state,proof);const model=text(proof.model||'Android'),previous=state.store.deviceRegisteredModel||'';return request('/api/middle/device-info/get?ydDeviceType=Android&ydDeviceToken='+encodeURIComponent(proof.ydDeviceToken),{ydDeviceType:'Android',ydDeviceToken:String(proof.ydDeviceToken),initType:previous?previous===model?0:2:1,imei:'null',androidId:text(proof.androidId||''),oaid:''},context,{...state,step:'deviceRegistered',deviceAfter:after,deviceModel:model},'eapi');}
function qrSubmit(context,state,proof){const action=state.params.action,p=state.params.parameters;if(action==='preparePcQrLoginSecurity')return done({ready:true},state,context);const key=state.qrKey||p.key||state.store.pcQrKey;if(!key)problem('INVALID_RESPONSE');state.store.pcQrKey=String(key);const uid=state.uid||knownUid(context);if(!uid)return request('/api/w/nuser/account/get',{},context,{...state,step:'qrAccount',qrProof:proof},'eapi');return request('/api/login/qrcode/server/login',{key:String(key),type:action==='cancelPcQrLogin'?'3':action==='authorizePcQrLogin'?'2':'1',userid:id(uid),checkToken:String(proof.checkToken),...(p.clientTraceId?{clientTraceId:text(p.clientTraceId,1000)}:{})},context,{...state,step:'qrSubmitted'},'eapi',{headers:{'X-Netease-Anti-Cheat-Token':String(proof.headerAntiCheatToken),'X-Netease-Yd-Device-Token':String(proof.ydDeviceToken),'X-Netease-NMCID':text(proof.securityCookies?.nmcid),'X-Netease-NMDI':text(proof.securityCookies?.nmdi),'X-Netease-NMTID':text(proof.securityCookies?.nmtid)}});}

const OFFICIAL_PAGES={
 Musician:['网易音乐人','https://music.163.com/m/at/6006b917f6d4c156ffc7071c'],
 MusicianCenter:['音乐人工作台','https://music.163.com/musician/artist/home'],
 MusicianApply:['申请音乐人','https://music.163.com/musician/artist/apply'],
 PhoneBinding:['手机绑定','https://music.163.com/st/platform/bind'],
 ThirdPartyBinding:['第三方账号绑定','https://music.163.com/#/user/binding'],
 LoginProtection:['登录保护','https://music.163.com/st/platform/protect'],
 DeviceManagement:['设备管理','https://st.music.163.com/g/device?full_screen=true&keep_status_bar=true'],
 SecurityCenter:['账号安全','https://st.music.163.com/st/user-new/securitycenter/index.html']
};
const WEB_ALIASES={'device.info':'device.info','page.info':'page.info','page.setTitle':'page.title','page.setUI':'page.ui','navigator.openURL':'navigation.open','browser.open':'navigation.open','nm.login.openURL':'navigation.open','navigator.pop':'navigation.close','user.isLogin':'session.present','nm.user.isLogin':'session.present','user.baseinfo':'session.profile','nm.user.baseinfo':'session.profile','baseUser.info':'session.profile','nm.user.h5UserInfo':'session.profile','user.login':'session.login','nm.user.login':'session.login','toast.show':'toast.show'};
function openOfficialPage(context,state){
 accountRequired(context,state.store);
 const pageName=state.params.parameters.page,page=OFFICIAL_PAGES[pageName];
 if(!page)problem('UNSUPPORTED');
 const allowedHosts=['music.163.com','st.music.163.com'],cookieHeader=officialPageCookie(context,state);
 return hostEffect(context,state,'web.page',{
  url:page[1],
  title:page[0],
  cookieNames:['MUSIC_U','MUSIC_A','__csrf'],
  cookieHeaders:Object.fromEntries(allowedHosts.map(host=>[host,cookieHeader])),
  allowedHosts,
  userAgentSuffix:`CloudMusic/0.1.2 NeteaseMusic/${MOBILE_PROFILE.appver}`,
  clientAppVersion:MOBILE_PROFILE.appver,
  bridgeAliases:WEB_ALIASES,
  urlMappings:[{scheme:'orpheus',host:'rnpage',pathPrefix:'/ReactNativeMusician',feature:'web',action:'openPage',parameters:{page:'MusicianApply'}}]
 },'webPage');
}

function officialPageCookie(context,state){
 const header=cookie(context,state.store),fields={...object(context.config),...state.store};
 const values={
  MUSIC_U:token(header,'MUSIC_U'),
  MUSIC_A:token(header,'MUSIC_A'),
  URS_APPID:text(fields.ursAppId,1000)||token(header,'URS_APPID'),
  __csrf:token(header,'__csrf'),
  deviceId:text(fields.deviceId,8192)||token(header,'deviceId'),
  sDeviceId:text(fields.sDeviceId,8192)||token(header,'sDeviceId'),
  os:MOBILE_PROFILE.os,
  appver:MOBILE_PROFILE.appver
 };
 return Object.entries(values).filter(([,value])=>value.trim()&&!/[;\r\n]/.test(value)).map(([key,value])=>key+'='+value).join('; ');
}

const SHUFFLE_PARENT='RandomPlaylist_Adjustment_Android';
const SHUFFLE_CHILDREN={t1:'RandomPlaylist_Adjustment_T1_Android',t2:'RandomPlaylist_Adjustment_T2_Android',t3:'RandomPlaylist_Adjustment_T3_Android'};
function shufflePolicyResponse(body,name){
 if(!body||Number(body.code)!==200||!Array.isArray(body.data))return null;
 const row=body.data.find(value=>value&&value.abtestname===name),data={};
 if(row){
  const group=['c','t','t1','t2','t3','t4'].includes(row.abtestgroup)?row.abtestgroup:'c',raw=object(row.clientConfig),clientConfig={};
  for(const key of ['a0','b0','c0','d0','e0','maxFetchPlayRecordCount0','a4','a5','a6'])if(has(raw,key))clientConfig[key]=typeof raw[key]==='string'?text(raw[key].trim(),1000):typeof raw[key]==='number'?raw[key]:null;
  data[name]={expGroupName:group,clientConfig};
 }
 return {code:200,data};
}
function shufflePolicyRequest(context,state,name=SHUFFLE_PARENT){return request('/api/experiment/group/batch/get',{codeNames:name},context,{...state,step:name===SHUFFLE_PARENT?'shufflePolicyParent':'shufflePolicyChild'},'eapi',{errorResponse:true,headers:{'X-Netease-Eapi-Profile':'android'}});}
function respondShufflePolicy(response,state,context){
 let body;try{body=parseResponse(response,state,context);}catch(error){if(['AUTH_REQUIRED','AUTH_EXPIRED','CANCELLED'].includes(error.sourceCode))throw error;body=null;}
 if(state.step==='shufflePolicyParent'){
  const parent=shufflePolicyResponse(body,SHUFFLE_PARENT),name=SHUFFLE_CHILDREN[parent?.data?.[SHUFFLE_PARENT]?.expGroupName];
  return name?shufflePolicyRequest(context,{...state,shuffleParent:parent},name):done({parent,child:null},state,context);
 }
 if(state.step==='shufflePolicyChild'){
  const name=SHUFFLE_CHILDREN[state.shuffleParent?.data?.[SHUFFLE_PARENT]?.expGroupName];
  return done({parent:state.shuffleParent,child:shufflePolicyResponse(body,name)},state,context);
 }
 problem('INVALID_RESPONSE');
}

const FEATURES={
 web:['openPage'],
 messages:['privateConversations','officialConversations','privateMessages','sendPrivateText','messageContacts','sendPrivateResource'],
 together:['parseInvitation','invitationLink','listenTogetherStatus','createListenTogetherRoom','checkListenTogetherRoom','acceptListenTogetherRoom','reportListenTogetherCommand','listenTogetherPlayback','reportListenTogetherPlaylist','sendListenTogetherHeartbeat','endListenTogetherRoom'],
 recognition:['match'],
 playback:['alternateVersion'],
 account:['accountProfile','accountDetail','accountPlaylists','accountConnections','setArtistFollowed'],
 podcasts:['podcastHome','podcasts','podcastDetail','podcastProgram','podcastPrograms','subscribedPodcasts','createdPodcasts','setPodcastSubscribed','search'],
 discovery:['searchCategories','searchDiscovery','dailySongs','homePlayback','personalRadio','cloudShuffle','shuffleInput','shufflePolicy','privateFmModes','intelligence','topLists','playlistCategories','searchSuggestions','searchHot'],
 security:['summary','musician','phoneBinding','beginPhoneBinding','sendPhoneBindingCode','submitPhoneBindingCode','confirmPhoneBinding','devices','authorizations','removeDevice','revokeAuthorization','sendDeviceVerificationCode','bindings','protection'],
 cloud:['cloudSongs','deleteCloudSong','uploadCloudSong'],
 stats:['userPlayRecords','listeningStatsSummary','listeningStatsReport','listeningStatsYears','recentSongs'],
 history:['recordPlaybackStart','recordPlaybackDuration'],
 social:['shareLink','shareToTimeline','songWiki','comments','floorComments','sendComment','likeComment'],
 login:['parsePcQr','exportSession','sessionState','logout','importCookie','webLogin','loginWithMobilePassword','loginWithUpSms','accountProfile','qrKey','qrStatus','pcQrLogin','preparePcQrLoginSecurity','markPcQrScanned','authorizePcQrLogin','cancelPcQrLogin','requestMobileSmsCode','loginWithMobileSms','confirmPhoneReuseLogin','cancelPhoneReuseLogin']
};
const WRITE_ACTIONS=new Set(['sendPrivateText','sendPrivateResource','setArtistFollowed','setPodcastSubscribed','removeDevice','revokeAuthorization','sendDeviceVerificationCode','deleteCloudSong','reportListenTogetherCommand','reportListenTogetherPlaylist','sendListenTogetherHeartbeat','endListenTogetherRoom','shareToTimeline','sendComment','likeComment','recordPlaybackStart','recordPlaybackDuration']);
function nonempty(value,max=10000){const result=text(value,max);if(!result.trim())problem('INVALID_RESPONSE');return result;}
function signed(value,fallback=-1){const number=Number(value);return Number.isSafeInteger(number)?number:fallback;}
function featureParams(params){const p=object(params),feature=String(p.feature),action=String(p.action);if(feature==='online'){const family=Object.keys(FEATURES).find(key=>FEATURES[key].includes(action));if(!family)problem('UNSUPPORTED');return {feature:family,action,parameters:object(p.parameters)};}if(!FEATURES[feature]?.includes(action))problem('UNSUPPORTED');return {feature,action,parameters:object(p.parameters)};}
function contacts(value){if(!value||!value.userId)return null;return {id:id(value.userId),nickname:text(value.nickname)||'NetEase user',avatarUrl:artwork(value.avatarUrl)||null,signature:text(value.signature)||null,remarkName:text(value.remarkName)||null,avatarBadgeUrl:artwork(value.avatarDetail?.identityIconUrl)||null};}
function parseJson(value,fallback={}){if(value&&typeof value==='object')return value;try{return parseJSON(value);}catch(_){return fallback;}}
function shareResource(kind,value){if(!value||!value.id)return null;const album=object(value.al||value.album),artists=artistNames(value.ar||value.artists);return {kind,id:id(value.id),title:text(value.name)||kind,subtitle:kind==='Playlist'?text(value.creator?.nickname)||null:artists.map(v=>v.name).join(' / ')||text(value.artist?.name)||null,artworkUrl:artwork(kind==='Song'?album.picUrl:kind==='Playlist'?value.coverImgUrl||value.picUrl:value.picUrl)||null};}
function messagePayload(serialized){const wire=parseJson(serialized,null);if(!wire||typeof wire!=='object')return {text:text(serialized,20000),resource:null};let resource=null;for(const [field,kind]of [['song','Song'],['playlist','Playlist'],['album','Album']])if(wire[field]){resource=shareResource(kind,wire[field]);break;}return {text:text(wire.msg,20000).trim(),resource};}
function conversation(value){const from=contacts(value.fromUser),to=contacts(value.toUser),users=[from?.id||'0',to?.id||'0'].sort((a,b)=>a.length-b.length||a.localeCompare(b));const payload=messagePayload(value.lastMsg);return {id:users.join('-'),fromUser:from,toUser:to,lastMessageTime:integer(value.lastMsgTime,0,0,Number.MAX_SAFE_INTEGER),summary:payload.text||payload.resource?.title||'',unreadCount:integer(value.newMsgCount),isOfficialGroup:integer(value.aggregationType)===1||[from,to].some(user=>user&&(user.id==='8888'||user.nickname==='官方号消息'))};}
function privateMessage(value){const time=integer(value.time,0,0,Number.MAX_SAFE_INTEGER);return {id:text(value.id||time),fromUser:contacts(value.fromUser),toUser:contacts(value.toUser),time,payload:messagePayload(value.msg)};}
function room(value){if(!value||!value.roomId)problem('INVALID_RESPONSE');return {id:text(value.roomId),creatorId:text(value.creatorId),users:array(value.roomUsers).filter(user=>user.userId).map(user=>({id:text(user.userId),nickname:text(user.nickname)||'NetEase user',avatarUrl:artwork(user.avatarUrl)||null})),createTime:value.roomCreateTime||null,effectiveDurationMs:value.effectiveDurationMs||null};}
function identifier(value,depth=0){if(depth>5)return null;if(value&&typeof value==='object')return identifier(value.id??value.value??value.songId,depth+1);const result=String(value??'');return /^[1-9][0-9]{0,18}$/.test(result)?result:null;}
function alternateVersionTrack(body,trackId){
 const data=object(body.data),song=object(data.rcmd),privilege=object(data.sp);
 if(data.type!==4||String(data.originSong?.id)!==trackId)return null;
 const candidate=typeof song.id==='string'||Number.isSafeInteger(song.id)?identifier(song.id):null;
 if(!candidate||candidate===trackId||typeof song.name!=='string'||!song.name.trim())return null;
 if(privilege.id!=null&&String(privilege.id)!==candidate)return null;
 if(Number(song.st)<0||Number(privilege.st)<0||privilege.pl!=null&&Number(privilege.pl)<=0||privilege.plLevel==='none')return null;
 const track=trackData(song,privilege);
 delete track.hasAlternateVersion;
 return track;
}
function togetherPlayback(data){const playlist=object(data.playlist),mode=text(playlist.playMode),random=/RANDOM|SHUFFLE/i.test(mode),songs=array(object(playlist[random?'randomList':'displayList']).result).map(value=>identifier(value)).filter(Boolean),command=object(data.playCommand),play=text(command.playStatus).toUpperCase(),type=text(command.commandType).toUpperCase();return {songIds:[...new Set(songs)],playMode:mode||null,command:Object.keys(command).length?{commandType:type||null,targetSongId:identifier(command.targetSongId),formerSongId:identifier(command.formerSongId),progressMs:integer(command.progress,0,0,Number.MAX_SAFE_INTEGER),isPlaying:['PLAY','PLAYING'].includes(play)?true:['PAUSE','PAUSED'].includes(play)?false:['PLAY','GOTO','NEXT','PREV'].includes(type)?true:type==='PAUSE'?false:null,clientSequence:integer(command.clientSeq,0,0,Number.MAX_SAFE_INTEGER),serverSequence:integer(command.serverSeq,0,0,Number.MAX_SAFE_INTEGER)}:null};}
const READ_FALLBACK=new Set(['privateConversations','privateMessages','messageContacts','listenTogetherStatus','accountDetail','accountPlaylists','accountConnections','podcasts','podcastDetail','podcastProgram','podcastPrograms','subscribedPodcasts','createdPodcasts','cloudSongs','userPlayRecords','listeningStatsSummary','listeningStatsReport','listeningStatsYears','recentSongs']);
function featureRequest(path,fields,context,state,mode='weapi',step='feature'){return request(path,fields,context,{...state,step,mode,wirePath:path,wireFields:fields},mode);}

const PHONE_BINDING_ACTIONS=new Set(['beginPhoneBinding','sendPhoneBindingCode','submitPhoneBindingCode','confirmPhoneBinding']);
const PHONE_BINDING_RISK={8810:'unsafeEnvironment',8820:'unsupportedClient',8821:'captchaRequired'};
const PHONE_REPLACEMENT_LIMIT={8840:'frequencyLimit',8841:'recentLogin'};
const PHONE_REPLACEMENT_SCENE=2;
function phoneBindingOwner(context,state){
 const session=authKey(context,state.store);
 if(!session)problem('AUTH_REQUIRED');
 return md5(session);
}
function savePhoneBindingFlow(state,flow){
 state.store.phoneBindingFlow=JSON.stringify({...flow,expiresAt:Date.now()+300000});
}
function phoneBindingInput(context,state,parameters){
 const flow=object(parseJson(state.store.phoneBindingFlow,null)),action=state.params.action;
 if(flow.id!==parameters.flowId||flow.owner!==phoneBindingOwner(context,state)||!Number.isSafeInteger(flow.expiresAt))problem('VERIFICATION_REQUIRED');
 if(flow.expiresAt<=Date.now())return null;
 const expectedConfirmation=action==='confirmPhoneBinding';
 if(expectedConfirmation?flow.stage!=='confirm':!['old','new'].includes(flow.stage))problem('VERIFICATION_REQUIRED');
 const {phone,countryCode}=normalizePhone(parameters),phoneDigest=md5(flow.id+':'+countryCode+':'+phone);
 if(action==='sendPhoneBindingCode')return {flow,phone,countryCode,phoneDigest};
 if(flow.phoneDigest!==phoneDigest)problem('VERIFICATION_REQUIRED');
 const code=String(parameters.code??'');
 if(!/^[0-9]{4,8}$/.test(code))problem('INVALID_RESPONSE');
 return {flow,phone,countryCode,code,phoneDigest};
}
function phoneBindingExpired(context,state){
 delete state.store.phoneBindingFlow;
 return done({stage:'expired',reason:'flowExpired'},state,context);
}
function phoneBindingProof(context,state,phoneBindingStep){
 const {feature,action}=state.params;
 const name=phoneBindingStep==='safecheck'&&state.phoneBindingCaptchaAttempted?'netease.accountCaptcha':'netease.securityHeaders';
 const continuation=persistPlan(planKey(feature,action),context,
  {...state,phoneBindingStep,params:{feature,action,parameters:{}}},{phase:'phoneBindingSecurity'},true);
 // The executor owns this frame and the original user input until the effect completes.
 return {result:{hostEffect:{type:'sdk.call',parameters:{name,arguments:{}}},continuation}};
}
function startPhoneBinding(context,state){
 const {action,parameters}=state.params,phoneBindingOwnerDigest=phoneBindingOwner(context,state);
 if(action==='beginPhoneBinding')return phoneBindingProof(context,{...state,phoneBindingOwnerDigest,phoneBindingId:secureHex(context)},'status');
 if(!phoneBindingInput(context,state,parameters))return phoneBindingExpired(context,state);
 return phoneBindingProof(context,{...state,phoneBindingOwnerDigest},action==='sendPhoneBindingCode'?'send':'submit');
}
function resumePhoneBindingSecurity(context,state,result,parameters){
 if(phoneBindingOwner(context,state)!==state.phoneBindingOwnerDigest)problem('AUTH_EXPIRED');
 const proof=object(result),checkToken=nonempty(proof.checkToken,16000);
 let path,fields;
 switch(state.phoneBindingStep){
  case 'status':
   path='/api/user/binding/cellphone';fields={};break;
  case 'safecheck':
   path='/api/user/bindorunbind/safecheck';
   fields={
    yidunDeviceToken:nonempty(proof.ydDeviceToken,16000),
    bizType:state.phoneBindingBound?'replace_cellphone':'bind_cellphone',
    subBizType:'0',
    secureCaptcha:state.phoneBindingCaptchaAttempted?nonempty(proof.validate,16000):''
   };
   break;
  case 'replaceCheck':
   path='/api/feedback/account/cellphone/replace/check';fields={};break;
  case 'send':
  case 'submit':{
   const input=phoneBindingInput(context,state,parameters);
   if(!input)return phoneBindingExpired(context,state);
   const {flow,phone,countryCode,code,phoneDigest}=input;
   state.phoneBindingFlow=flow;
   state.phoneBindingPhoneDigest=phoneDigest;
   // The Android bridge converts POST form values to strings before EAPI encryption.
   const scene=String(flow.scene);
   if(state.phoneBindingStep==='send'){
    path='/api/middle/captcha/sent/v1';
    fields={scene,ctcode:countryCode,cellphone:phone,...(flow.stage==='old'?{type:'1'}:{})};
   }else{
    path='/api/feedback/account/cellphone/replace';
    fields=flow.stage==='old'?{scene,oldTel:phone,oldcaptcha:code,oldCountryCode:countryCode}:
     {scene,newTel:phone,countryCode,captcha:code,...(flow.stage==='confirm'?{confirm:'true'}:{})};
   }
   break;
  }
  default:problem('INVALID_RESPONSE');
 }
 const cookies=object(proof.securityCookies);
 return request(path,{...fields,rnBundleName:'find-account-back',rnBundleVersion:'0.0.2',checkToken},context,state,'eapi',
  {headers:{'X-Netease-Eapi-Profile':'android','X-Netease-NMCID':text(cookies.nmcid),'X-Netease-NMDI':text(cookies.nmdi),
   'X-Netease-NMTID':text(cookies.nmtid)},errorResponse:true});
}
function phoneBindingReady(context,state,stage){
 const flow={
  id:state.phoneBindingId,owner:state.phoneBindingOwnerDigest,stage,
  scene:state.phoneBindingBound?PHONE_REPLACEMENT_SCENE:8
 };
 savePhoneBindingFlow(state,flow);
 return done({flowId:flow.id,stage,bound:state.phoneBindingBound,maskedNumber:state.phoneBindingMaskedNumber},state,context);
}
function phoneBindingErrorMessage(body){
 for(const value of [body.message,body.msg]){
  if(typeof value!=='string')continue;
  const message=value.replace(/[\p{Cc}\p{Cf}]+/gu,' ').trim().slice(0,240).replace(/[\uD800-\uDBFF]$/,'').trimEnd();
  if(message)return message;
 }
 return '';
}
function respondPhoneBinding(response,state,context){
 const step=state.phoneBindingStep,flow=state.phoneBindingFlow;
 if(response.status===0&&response.error)problem(response.error==='TIMEOUT'?'TIMEOUT':response.error==='NETWORK'?'NETWORK':'INVALID_RESPONSE');
 const recognized=step==='safecheck'?[8810,8820,8821,8830]:step==='replaceCheck'?[8840,8841]:[];
 const body=parseResponseEnvelope(response);
 const code=Number(body.code),data=object(body.data??body);
 if(code!==200&&(step==='send'||step==='submit')&&![301,401,403].includes(code)){
  const message=phoneBindingErrorMessage(body);
  if(step==='submit'&&flow.stage==='new'&&flow.scene===PHONE_REPLACEMENT_SCENE&&!flow.oldPhoneVerified&&
     code===400&&message==='验证信息为空'){
   savePhoneBindingFlow(state,{...flow,stage:'old',phoneDigest:undefined});
   return done({stage:'old',reason:'missingVerification'},state,context);
  }
  if(message)return {result:{stage:'rejected',message}};
 }
 requireResponseCode(code,recognized);
 if(code!==200&&!recognized.includes(code))problem('INVALID_RESPONSE');
 switch(step){
  case 'status':{
   if(typeof data.bind!=='boolean')problem('INVALID_RESPONSE');
   state.phoneBindingBound=data.bind;
   const number=text(data.number,32);
   state.phoneBindingMaskedNumber=/^[+\d* -]{5,32}$/.test(number)?
    number.includes('*')?number:'****'+number.replace(/\D/g,'').slice(-4):null;
   return phoneBindingProof(context,state,'safecheck');
  }
  case 'safecheck':
   if(code===8821&&!state.phoneBindingCaptchaAttempted){
    return phoneBindingProof(context,{...state,phoneBindingCaptchaAttempted:true},'safecheck');
   }
   if(has(PHONE_BINDING_RISK,code))return done({stage:'blocked',reason:PHONE_BINDING_RISK[code]},state,context);
   if(state.phoneBindingBound)return phoneBindingProof(context,{...state,phoneBindingNeedsOld:code===8830},'replaceCheck');
   if(code!==200)problem('VERIFICATION_REQUIRED');
   return phoneBindingReady(context,state,'new');
  case 'replaceCheck':
   if(has(PHONE_REPLACEMENT_LIMIT,code))return done({stage:'blocked',reason:PHONE_REPLACEMENT_LIMIT[code]},state,context);
   return phoneBindingReady(context,state,state.phoneBindingNeedsOld?'old':'new');
  case 'send':
   savePhoneBindingFlow(state,{...flow,phoneDigest:state.phoneBindingPhoneDigest});
   return done({stage:flow.stage,status:'sent',cooldownSeconds:60},state,context);
  case 'submit':{
   if(flow.stage==='old'){
    savePhoneBindingFlow(state,{...flow,stage:'new',oldPhoneVerified:true,phoneDigest:undefined});
    return done({stage:'new'},state,context);
   }
   const phoneCheck=object(data.phoneCheckResult),exist=phoneCheck.exist;
   if([true,1,'true','1'].includes(data.replaceResult)||exist===-1||exist==='-1'){
    delete state.store.phoneBindingFlow;
    return done({stage:'complete'},state,context);
   }
   // Large numeric account IDs are preserved as strings by parseJSON.
   const existingAccount=Number.isSafeInteger(exist)&&exist>=0||
    typeof exist==='string'&&/^(?:0|[1-9][0-9]{0,18})$/.test(exist);
   // NetEase also renders conflict details from the returned phone and account name.
   const conflictDetails=typeof phoneCheck.cellphone==='string'&&/^[+\d* -]{5,32}$/.test(phoneCheck.cellphone)&&
    typeof phoneCheck.nickname==='string'&&phoneCheck.nickname.trim().length>0;
   if(flow.stage==='new'&&(existingAccount||conflictDetails)){
    savePhoneBindingFlow(state,{...flow,stage:'confirm'});
    return done({stage:'confirm',reason:'phoneInUse'},state,context);
   }
   problem('INVALID_RESPONSE','unrecognized-phone-replace-result',code);
  }
  default:problem('INVALID_RESPONSE');
 }
}

function cloudShuffleRequest(playlistId,context,state,route='native'){
 const p=state.params.parameters,path='/api/playlist/random/list/get',fields={playlistId:id(playlistId),songId:id(p.songId)},alg=text(p.alg,1000);
 if(route==='native'||alg)fields.alg=alg;
 const extra=route==='native'?{host:API,eapiNumericFields:['playlistId','songId']}:{eapiEnvelope:{header:'{}',e_r:route==='tv'?true:'true'},...(route==='tv'?{host:'https://interfacetv.music.163.com'}:{})};
 return request(path,fields,context,{...state,step:'feature',mode:'eapi',shuffleRoute:route,wirePath:path,wireFields:fields},'eapi',{errorResponse:true,...extra});
}
function cloudShuffleResult(body){
 const data=object(body.data);if(data.songIds!=null&&!Array.isArray(data.songIds))problem('INVALID_RESPONSE');
 let values=data.songIds;
 if(!values?.length&&Array.isArray(data.songData)&&data.songData.length&&Array.isArray(data.privileges))values=data.songData.map(value=>value?.id);
 if(!Array.isArray(values))problem('INVALID_RESPONSE');if(!values.length)problem('UNAVAILABLE');
 const order=values.map(value=>identifier(value));if(order.some(value=>!value))problem('INVALID_RESPONSE');
 return {order,tracks:mapped(array(data.songData).slice(0,30),trackData),unavailable:array(data.privileges).filter(value=>Number(value.st)<0||value.pl!=null&&Number(value.pl)===0&&(!text(value.playMaxBrLevel).trim()||text(value.playMaxBrLevel).toLowerCase()==='none')).map(value=>identifier(value.id)).filter(Boolean)};
}
function respondCloudShuffle(response,state,context){
 try{return done(cloudShuffleResult(parseResponse(response,state,context)),state,context);}
 catch(error){if(state.shuffleRoute!=='tv'&&['NETWORK','UNAVAILABLE'].includes(error?.sourceCode))return cloudShuffleRequest(state.wireFields.playlistId,context,state,state.shuffleRoute==='native'?'watch':'tv');throw error;}
}
function cloudShuffleLikedPlaylists(context,state,uid,offset=0){return request('/api/user/playlist',{uid,offset,limit:100,total:true},context,{...state,step:'cloudShuffleLikedPlaylists',shuffleUid:uid,shuffleOffset:offset},'weapi');}
function shuffleInputRequest(playlistId,context,state){return playlistRequest(playlistId,context,{...state,step:'shuffleInputDetail',playlistId:id(playlistId)});}
function commentThread(p){if(p.contentId!=null){const prefixes={track:'R_SO_4_',playlist:'A_PL_0_',album:'R_AL_3_',program:'A_DJ_1_'};if(!has(prefixes,p.contentType))problem('UNSUPPORTED');return prefixes[p.contentType]+id(p.contentId);}return nonempty(p.threadId,2048);}
function commentCursor(p){
 const cursor=text(p.cursor,2048);if(cursor.trim())return cursor;
 const sort=commentSort(p.sortType),offset=(integer(p.pageNo,1,1)-1)*integer(p.pageSize,20,1,100);
 return sort===2?'normalHot#'+offset:sort===3?'0':String(offset);
}
function commentSort(value){if(value==null)return 99;if(typeof value==='string'&&has({recommended:99,hot:2,time:3},value))return {recommended:99,hot:2,time:3}[value];const result=Number(value);if(![1,2,3,99].includes(result))problem('INVALID_RESPONSE');return result;}
function startFeature(params,context,state){
 const resumed=resumeEffect(params,context);if(resumed)return resumed;const f=featureParams(params),p=f.parameters,s=state||{params:f,store:newStore(context)};s.params=f;s.featureBound=true;const action=f.action;
 if(isMobileLogin(f))return startMobileLogin(params,context,s);
 if(action==='confirmPhoneReuseLogin')return startConfirmPhoneReuse(params,context,s);
 if(action==='cancelPhoneReuseLogin')return cancelPhoneReuse(params,context,s);
 if(action==='importCookie'){installWebCookie(context,s.store,nonempty(p.cookie,16000));return request('/api/w/nuser/account/get',{},context,{...s,step:'webAuthAccount'},'eapi');}
 if(action==='webLogin')return hostEffect(context,s,'web.auth',{url:'https://music.163.com/#/login',allowedHosts:['music.163.com'],cookieHosts:['music.163.com'],cookieNames:['MUSIC_U','MUSIC_A','__csrf']},'webAuth');
 if(action==='uploadCloudSong'){accountRequired(context,s.store);return p.file?cloudUploadStart(context,s,p.file):hostEffect(context,s,'files.pick',{mimeTypes:['audio/*'],multiple:false},'cloudPicked');}
 if(['pcQrLogin','preparePcQrLoginSecurity','markPcQrScanned','authorizePcQrLogin','cancelPcQrLogin'].includes(action)){accountRequired(context,s.store);if(String(s.store.sessionType||context.config?.sessionType).toLowerCase()!=='mobile')problem('UNSUPPORTED');if(action==='pcQrLogin')return hostEffect(context,s,'qr.scan',{},'qrScanned');return hostEffect(context,s,'sdk.call',{name:'netease.securityHeaders',arguments:{}},'qrSecurity');}
 if(f.feature==='web'&&action==='openPage')return openOfficialPage(context,s);
 if(action==='alternateVersion')return featureRequest('/api/song/copyright/rcmd',{songid:id(p.trackId)},context,s,'api');
 if(action==='parsePcQr')return done(parsePcQr(p.value),s,context);
 if(action==='searchCategories')return done(searchCategories(),s,context);
 if(action==='exportSession'){accountRequired(context,s.store);return done({label:'MUSIC_U',value:authKey(context,s.store)},s,context);}
 if(action==='sessionState'){const authenticatedValue=authenticated(context,s.store),kind=String(s.store.sessionType||context.config?.sessionType||'').toLowerCase();return done({authenticated:authenticatedValue,kind:authenticatedValue?(kind==='mobile'?'mobile':'web'):null},s,context);}
 if(action==='logout'){s.store={cookie:''};return done(true,s,context);}
 const ownedPodcast=p.kind==='voiceCollection'&&['podcastDetail','podcastProgram','podcastPrograms'].includes(action);
 if(ownedPodcast||!['match','podcastHome','podcasts','podcastDetail','podcastProgram','podcastPrograms','search','searchDiscovery','topLists','playlistCategories','searchSuggestions','searchHot','qrKey','qrStatus','requestMobileSmsCode','loginWithMobileSms','comments','floorComments','songWiki','accountDetail','accountPlaylists','accountConnections','userPlayRecords','shareLink'].includes(action))accountRequired(context,s.store);
 if(action==='summary')return startSecuritySummary(context,s);
 if(PHONE_BINDING_ACTIONS.has(action))return startPhoneBinding(context,s);
 if(['recordPlaybackStart','recordPlaybackDuration'].includes(action))return beginHistory(context,s);
 if(action==='musician')return hostEffect(context,s,'sdk.call',{name:'netease.securityHeaders',arguments:{}},'musicianSecurity');
 const send=(path,fields={},mode='weapi')=>featureRequest(path,fields,context,s,mode);
 if(action==='shareLink'){const resource=object(p.resource),kind=String(resource.kind||'').toLowerCase(),path={song:'song',playlist:'playlist',album:'album'}[kind];if(!path)problem('UNSUPPORTED');return done('https://music.163.com/'+path+'?id='+id(resource.id),s,context);}
 if(action==='parseInvitation'){const parsed=resolveLink({text:nonempty(p.text,16000)});return done(parsed?.featureRoute==='listen_together'?parsed.parameters.invitation:null,s,context);}
 if(action==='invitationLink')return done('https://st.music.163.com/listen-together/share?'+Object.entries({roomId:nonempty(p.roomId,2048),inviterId:nonempty(p.inviterId,2048),songId:id(p.songId)}).map(([key,value])=>key+'='+encodeURIComponent(value)).join('&'),s,context);
 switch(action){
  case 'privateConversations':return send('/api/msg/private/users',{offset:integer(p.offset),limit:integer(p.limit,50,1,100),total:'true'});
  case 'officialConversations':return send('/api/communication/aggregation/dialogue/list',{dialogueAggregationQueryMeta:JSON.stringify({aggregationType:1,relatedId:8888,time:signed(p.before),limit:integer(p.limit,20,1,100)})},'eapi');
  case 'privateMessages':return send('/api/msg/private/history',{userId:id(p.userId),time:signed(p.before),limit:integer(p.limit,100,1,100),total:'true'});
  case 'sendPrivateText':case 'sendPrivateResource':{const recipients=[...new Set(ids(p.userIds))].sort();if(!recipients.length)problem('INVALID_RESPONSE');const resource=object(p.resource),type=action==='sendPrivateText'?'text':String(resource.kind||'').toLowerCase();if(!['text','song','playlist','album'].includes(type))problem('UNSUPPORTED');const body={type,msg:action==='sendPrivateText'?nonempty(p.message,5000):text(p.message,5000),userIds:JSON.stringify(recipients)};if(type!=='text')body.id=id(resource.id);return send('/api/msg/private/send',body,'eapi');}
  case 'messageContacts':return send('/api/user/getfollows/'+id(p.userId),{offset:integer(p.offset),limit:integer(p.pageSize||p.limit,100,1,100),order:true});
  case 'listenTogetherStatus':return send('/api/listen/together/status/get');
  case 'createListenTogetherRoom':return send('/api/listen/together/room/create',{refer:'songplay_more'},'eapi');
  case 'checkListenTogetherRoom':return send('/api/listen/together/room/check',{roomId:nonempty(p.roomId,2048)},'eapi');
  case 'acceptListenTogetherRoom':return send('/api/listen/together/play/invitation/accept',{refer:'inbox_invite',roomId:nonempty(p.roomId,2048),inviterId:id(p.inviterId)},'eapi');
  case 'reportListenTogetherCommand':{const named={Play:'PLAY',Pause:'PAUSE',Next:'NEXT',Previous:'PREV',GoTo:'GOTO',Progress:'PROGRESS'};const command=named[p.command]||String(p.command||p.commandType).toUpperCase();if(!['PLAY','PAUSE','GOTO','NEXT','PREV','PROGRESS'].includes(command))problem('UNSUPPORTED');return send('/api/listen/together/play/command/report',{roomId:nonempty(p.roomId,2048),commandInfo:JSON.stringify({commandType:command,progress:integer(p.progressMs,0,0,Number.MAX_SAFE_INTEGER),playStatus:p.isPlaying?'PLAY':'PAUSE',formerSongId:p.formerSongId==null?'-1':id(p.formerSongId),targetSongId:id(p.targetSongId),clientSeq:integer(p.clientSequence,0,0,Number.MAX_SAFE_INTEGER)})},'eapi');}
  case 'listenTogetherPlayback':return send('/api/listen/together/sync/playlist/get',{roomId:nonempty(p.roomId,2048)},'eapi');
  case 'reportListenTogetherPlaylist':return send('/api/listen/together/sync/list/command/report',{roomId:nonempty(p.roomId,2048),playlistParam:JSON.stringify({commandType:'REPLACE',version:[{userId:id(p.userId),version:integer(p.version,0,0,Number.MAX_SAFE_INTEGER)}],anchorSongId:'',anchorPosition:-1,randomList:ids(p.randomSongIds),displayList:ids(p.displaySongIds)})},'eapi');
  case 'sendListenTogetherHeartbeat':return send('/api/listen/together/heartbeat',{roomId:nonempty(p.roomId,2048),songId:id(p.songId),playStatus:p.isPlaying?'PLAY':'PAUSE',progress:integer(p.progressMs,0,0,Number.MAX_SAFE_INTEGER)},'eapi');
  case 'endListenTogetherRoom':return send('/api/listen/together/end/v2',{roomId:nonempty(p.roomId,2048)},'eapi');
  case 'match':{const duration=integer(p.duration,0,1,15);if(!duration)problem('INVALID_RESPONSE');const query={sessionId:'0123456789abcdef',algorithmCode:'shazam_v2',duration,rawdata:nonempty(p.fingerprint,200000),times:1,decrypt:1};const out=send('/api/music/audio/match',{},'api');out.request.method='GET';out.request.url+='?'+Object.entries(query).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');delete out.request.body;return out;}
  case 'accountProfile':return send('/api/w/nuser/account/get',{},'eapi');
  case 'accountDetail':return send('/api/v1/user/detail/'+id(p.userId));
  case 'accountPlaylists':return send('/api/user/playlist',{uid:id(p.userId),offset:integer(p.offset),limit:Math.min(100,integer(p.limit,100,1,2000)),includeVideo:true});
  case 'accountConnections':{const followers=String(p.type).toLowerCase()==='followers';return send((followers?'/api/user/getfolloweds/':'/api/user/getfollows/')+id(p.userId),{offset:integer(p.offset),limit:Math.min(30,integer(p.pageSize||p.limit,30,1,100)),...(followers?{userId:id(p.userId),time:'0',getcounts:'true'}:{order:true})});}
  case 'setArtistFollowed':return send('/api/artist/'+(p.followed?'sub':'unsub'),{artistId:id(p.id),artistIds:JSON.stringify([id(p.id)])});
  case 'podcastHome':return send('/api/djradio/category/get');
  case 'podcasts':return send('/api/djradio/hot',{cateId:signed(p.categoryId,0),offset:integer(p.offset),limit:integer(p.limit,30,1,100)});
  case 'podcastDetail':return send('/api/djradio/v2/get',{id:id(p.id||p.radioId)});
  case 'podcastProgram':return send('/api/dj/program/detail',{id:id(p.id||p.programId)});
  case 'podcastPrograms':return send('/api/dj/program/byradio',{radioId:id(p.id||p.radioId),offset:integer(p.offset),limit:integer(p.limit,30,1,100),asc:p.ascending===true});
  case 'subscribedPodcasts':return send('/api/djradio/get/subed',{offset:integer(p.offset),limit:integer(p.limit,50,1,100),total:true});
  case 'createdPodcasts':return send('/api/social/my/created/voicelist/v1',{
   limit:integer(p.limit,20,1,50),needFee:true,...createdPodcastCursor(p.cursor)
  });
  case 'setPodcastSubscribed':return send('/api/djradio/'+(p.subscribed?'sub':'unsub'),{id:id(p.id)});
  case 'search':return request('/api/search/get/',{s:nonempty(p.query),type:1009,offset:integer(p.offset),limit:integer(p.limit,30,1,100)},context,{...s,step:'feature'},'api',{headers:{'X-Netease-Cookie-OS':'pc'}});
  case 'searchDiscovery':return send('/api/personalized/playlist',{limit:integer(p.limit,10,1,100),total:true,n:1000},'eapi');
  case 'dailySongs':return send('/api/v3/discovery/recommend/songs');
  case 'homePlayback':
   if(p.kind==='inlinePodcast'){const track=object(p.track);id(track.trackId);if(!track.title)problem('INVALID_RESPONSE');return done({tracks:[track],mediaType:'episode'},s,context);}
   if(p.kind==='podcast')return request('/api/dj/program/detail',{id:id(p.programId)},context,{...s,step:'homePodcast'},'weapi');
   if(p.kind==='intelligence'){
    const seedRequest=detailRequest([id(p.songId)],context,{...s,step:'homeIntelligenceSeed'});
    seedRequest.request.errorResponse=true;
    return seedRequest;
   }
   problem('UNSUPPORTED');
  case 'personalRadio':{const list=value=>ids(Array.isArray(value)?value:parseJson(value,[])),similar=p.similar===true||p.mode==='SIMILAR';if(similar)return send('/api/v1/radio/get',{limit:'3',sourceIds:JSON.stringify(list(p.seedTrackIds||p.sourceIds)),sourceType:'song',mode:'SIMILAR',unplaySonIds:JSON.stringify(list(p.recentTrackIds||p.unplaySonIds))},'weapi');const mode=({default:'DEFAULT',explore:'EXPLORE',familiar:'FAMILIAR',scene:'SCENE_RCMD'})[p.mode]||p.mode||'DEFAULT';if(!['DEFAULT','EXPLORE','FAMILIAR','SCENE_RCMD'].includes(mode))problem('UNSUPPORTED');return send('/api/v1/radio/get',{mode,entranceType:'newframework_daily_recommend_mix',limit:'3',openAidj:'false',unplaySongIds:JSON.stringify(list(p.recentTrackIds||p.unplaySongIds||p.recentSongIds).slice(-200)),...(mode==='SCENE_RCMD'?{subMode:nonempty(p.sceneCode||p.subMode,100),...(p.cascadeMode||p.fmCascadeModeStr?{fmCascadeModeStr:nonempty(p.cascadeMode||p.fmCascadeModeStr,1000)}:{})}:{})},'eapi');}
  case 'shufflePolicy':return shufflePolicyRequest(context,s);
  case 'cloudShuffle':case 'shuffleInput':{
   if(action==='shuffleInput'&&p.collection!=null&&p.collection!=='LIKED_TRACKS')problem('UNSUPPORTED');
   if(p.collection==null)return action==='shuffleInput'?shuffleInputRequest(p.playlistId,context,s):cloudShuffleRequest(p.playlistId,context,s);
   if(p.collection!=='LIKED_TRACKS')problem('UNSUPPORTED');
   if(action==='cloudShuffle')id(p.songId);const uid=knownUid(context);
   return uid?cloudShuffleLikedPlaylists(context,s,uid):request('/api/w/nuser/account/get',{},context,{...s,step:'cloudShuffleAccount'},'eapi');
  }
  case 'privateFmModes':return send('/api/link/position/show/resource',{positionCode:'FMTopModeDialog',extJson:JSON.stringify({isHomePageNewFramework:true,userSetFMMode:true,enableAutoPlay:true})},'eapi');
  case 'intelligence':return send('/api/playmode/intelligence/list',{songId:id(p.id),type:'fromPlayOne',playlistId:id(p.playlistId),startMusicId:id(p.startSongId),count:1},'api');
  case 'topLists':return send('/api/toplist');
  case 'playlistCategories':return send('/api/playlist/catalogue');
  case 'searchSuggestions':return send('/api/search/suggest/web/',{s:nonempty(p.query)},'api');
  case 'searchHot':return send('/api/search/hot/detail',{},'api');
  case 'phoneBinding':return send('/api/user/binding/cellphone');
  case 'protection':return send('/api/usersafe/loginprotect/status/get',{},'eapi');
  case 'devices':return send('/api/middle/user/device/list',{status:'',excStatus:'9'},'eapi');
  case 'authorizations':return send('/api/oauth/app/list/get',{type:p.history?'history':'access',page:JSON.stringify({cursor:text(p.cursor),size:30})},'eapi');
  case 'removeDevice':return send('/api/middle/user/security/device/kickoff',{deviceKey:nonempty(p.key),deviceKeys:'',captcha:text(p.captcha)},'eapi');
  case 'revokeAuthorization':return send('/api/oauth/app/cancel',{clientId:nonempty(p.clientId)},'eapi');
  case 'sendDeviceVerificationCode':return send('/api/sms/captcha/safe/sent',{ctcode:text(p.countryCode||'86',8)},'eapi');
  case 'bindings':if(p.userId)return send('/api/user/bindings/'+id(p.userId),{},'eapi');return featureRequest('/api/nuser/account/get',{},context,s,'eapi','featureBindingsAccount');
  case 'cloudSongs':return send('/api/v1/cloud/get',{offset:integer(p.offset),limit:integer(p.limit,100,1,200)});
  case 'deleteCloudSong':return send('/api/cloud/del',{songIds:[id(p.id)]});
  case 'userPlayRecords':return send('/api/v1/play/record',{uid:id(p.userId),type:p.allTime?0:1});
  case 'listeningStatsSummary':return send('/api/content/activity/listen/data/total');
  case 'listeningStatsReport':{const period={Week:'week',Month:'month',week:'week',month:'month'}[p.period];if(!period)problem('UNSUPPORTED');return send('/api/content/activity/listen/data/'+(p.endTimeMs?'report':'realtime/report'),{type:period,...(p.endTimeMs?{endTime:integer(p.endTimeMs,0,1,Number.MAX_SAFE_INTEGER)}:{})});}
  case 'listeningStatsYears':return send('/api/content/activity/listen/data/year/report');
  case 'recentSongs':return send('/api/play-record/song/list',{limit:integer(p.limit,100,1,100)});
  case 'shareToTimeline':{const resource=object(p.resource),type=String(resource.kind||'').toLowerCase();if(!['song','playlist'].includes(type))problem('UNSUPPORTED');return send('/api/share/friends/resource',{type,msg:text(p.message,5000),id:id(resource.id)},'eapi');}
  case 'songWiki':return send('/api/song/play/about/block/page',{songId:id(p.songId)},'eapi');
  case 'comments':return send('/api/v2/resource/comments',{threadId:commentThread(p),pageNo:integer(p.pageNo,1,1),pageSize:integer(p.pageSize,20,1,100),showInner:true,cursor:commentCursor(p),sortType:commentSort(p.sortType)},'eapi');
  case 'floorComments':return send('/api/resource/comment/floor/get',{parentCommentId:id(p.parentCommentId),threadId:commentThread(p),time:signed(p.time,-1),limit:integer(p.limit,20,1,100)});
  case 'sendComment':return send('/api/resource/comments/'+(p.delete?'delete':p.reply?'reply':'add'),{threadId:commentThread(p),content:p.delete?'':nonempty(p.content,2000),commentId:p.commentId?id(p.commentId):undefined},'eapi');
  case 'likeComment':return send('/api/v1/comment/'+(p.liked?'like':'unlike'),{threadId:commentThread(p),commentId:id(p.commentId)});
  case 'qrKey':return request('/api/login/qrcode/unikey',{type:1},context,{...s,step:'feature'},'api',{headers:{Cookie:'','X-Netease-Without-Account':'true'}});
  case 'qrStatus':return request('/api/login/qrcode/client/login',{key:nonempty(p.key),type:1},context,{...s,step:'feature'},'api',{headers:{Cookie:'','X-Netease-Without-Account':'true'}});
  default:problem('UNSUPPORTED');
 }
}
function respondFeature(response,state,context){
 const f=state.params,p=f.parameters,action=f.action;
 if(state.phoneBindingStep)return respondPhoneBinding(response,state,context);
 if(state.step==='songWikiTrackDetails'){
  let body;
  try{body=parseResponse(response,state,context);}
  catch(error){if(error.sourceCode==='CANCELLED')throw error;return done(state.wiki,state,context);}
  const privileges=privilegeMap(body.privileges);
  const marked=new Set(array(body.songs).filter(song=>hasAlternate(song,privileges.get(String(song?.id)))).map(song=>String(song.id)));
  const similarSongs=state.wiki.similarSongs.map(song=>marked.has(song.id)?{...song,hasAlternateVersion:true}:song);
  return done(publicIdentities({...state.wiki,similarSongs}),state,context);
 }
 if(action==='shufflePolicy')return respondShufflePolicy(response,state,context);
 if(action==='cloudShuffle'&&state.step==='feature')return respondCloudShuffle(response,state,context);
 if(state.step==='shuffleInputDetail'){
  const body=parseResponse(response,state,context),playlist=object(body.playlist);
  if(String(playlist.id)!==state.playlistId)problem('NOT_FOUND');
  return done({playlistId:state.playlistId,ids:playlistTrackIds(playlist),executionTimeoutMs:2000},state,context);
 }
 if(state.step==='cloudShuffleAccount'){
  let body;try{body=parseResponse(response,state,context);}catch(error){if(state.accountFallback)throw error;return request('/api/nuser/account/get',{},context,{...state,accountFallback:true},'eapi');}
  parseAccount(body,state,context);return cloudShuffleLikedPlaylists(context,state,state.uid);
 }
 if(state.step==='cloudShuffleLikedPlaylists'){
  const body=parseResponse(response,state,context),rows=requiredList(body.playlist),liked=rows.find(value=>String(object(value.creator).userId)===state.shuffleUid&&integer(value.specialType)===5);
  if(liked)return action==='shuffleInput'?shuffleInputRequest(liked.id,context,state):cloudShuffleRequest(liked.id,context,state);
  if(body.more===true&&rows.length)return cloudShuffleLikedPlaylists(context,state,state.shuffleUid,state.shuffleOffset+rows.length);
  problem('NOT_FOUND');
 }
 if(state.step==='historyNcbl'||state.step==='historyPcNcbl'||state.step==='historyWeblog')return respondHistory(response,state,context);
 if(state.step==='connectionArtist'){let detail;try{detail=parseResponse(response,state,context);}catch(_){detail=null;}const target=state.connectionPage.users[state.connectionArtistIndex],profile=detail?.profile;if(profile&&String(profile.userId||profile.id)===target.id&&identifier(profile.artistId))target.artistId=String(profile.artistId);state.connectionArtistIndex++;return resolveConnectionArtist(context,state);}
 if(state.step.startsWith('securitySummary'))return respondSecuritySummary(response,state,context);
 if(state.step==='musicianAuthentication'){const body=parseResponse(response,state,context);state.musicianAuth=object(body.data);return request('/api/nmusician/entrance/user/musician/info/get',{checkToken:state.security.checkToken},context,{...state,step:'musicianInfo'},'eapi',{headers:{'X-Netease-Anti-Cheat-Token':String(state.security.headerAntiCheatToken)}});}
 if(state.step==='musicianInfo'){const body=parseResponse(response,state,context),auth=state.musicianAuth,info=object(body.data);return done({musician:auth.musician===true,dj:auth.dj===true,creator:auth.daren===true,live:auth.live===true,userStatus:integer(info.userStatus),certificationStatus:integer(info.certStatus),remainingPublications:info.leftProductionTimes==null?null:integer(info.leftProductionTimes)},state,context);}
 if(state.step.startsWith('cloudUpload'))return respondCloudUpload(response,state,context);
 if(state.step==='urs')return respondUrs(response,state,context);
 if(state.step==='deviceRegistered'){const body=parseResponse(response,state,context),data=object(body.data);state.store.sDeviceId=nonempty(data.sDeviceId,16000);state.store.deviceRegisteredModel=state.deviceModel;if(data.initAppBySDeviceId===true)state.store.deviceId=state.store.sDeviceId;return state.deviceAfter==='mobile'?mobileFinal(context,state,{...state.security,deviceId:state.store.deviceId,sDeviceId:state.store.sDeviceId}):qrSubmit(context,state,{...state.security,deviceId:state.store.deviceId,sDeviceId:state.store.sDeviceId});}
 if(state.step==='qrAccount'){const body=parseResponse(response,state,context);parseAccount(body,state,context);return qrSubmit(context,state,state.qrProof);}
 if(state.step==='qrSubmitted'){
  const body=parseResponseEnvelope(response),code=Number(body.code);
  if(code===800)problem('AUTH_EXPIRED');
  if(code===8821)problem('VERIFICATION_REQUIRED','api-error',code);
  requireResponseCode(code,[]);
  if(code!==200)problem('INVALID_RESPONSE');
  mergeCookies(state.store,response,context);
  return done(action==='pcQrLogin'?{status:'scanned',platform:text(body.platform),key:state.store.pcQrKey}:action==='markPcQrScanned'?text(body.platform):true,state,context);
 }
 if(state.step==='phoneReuseInfo'){
  const body=parseResponseEnvelope(response),code=Number(body.code),reuse=object(state.phoneReuse);
  if(!reuse.id||!reuse.musicTu||!reuse.cookies)problem('UNAVAILABLE');
  if(code!==200){
   const message=sanitizedServiceMessage(body);
   if(![301,401,403].includes(code)&&message)return rejectLogin(code,message,state,context,true);
   requireResponseCode(code,[]);
  }
  const updates=responseCookies(response);
  if(updates.size){
   const merged=cookieMap(reuse.cookies);
   for(const [key,value]of updates){if(key!=='MUSIC_U'){if(value)merged.set(key,value);else merged.delete(key);}}
   reuse.cookies=cookieString(merged);
   if(merged.get('MUSIC_TU'))reuse.musicTu=merged.get('MUSIC_TU');
  }
  const data=object(body.data);
  const nickname=sanitizedUiText(data.nickName||data.nickname,120);
  const rawAvatar=artwork(data.avatarImgUrl||data.avatarUrl);
  const avatarUrl=rawAvatar&&rawAvatar.length<=2048&&!/[\p{Cc}\p{Cf}\s]/u.test(rawAvatar)?rawAvatar:null;
  const createTime=integer(data.createTime,0,0,Number.MAX_SAFE_INTEGER)||null;
  state.store.pendingPhoneReuse=JSON.stringify(reuse);
  delete state.store.ursLoginToken;delete state.store.ursUpSmsChallenge;
  return done({status:'phone_reuse_confirmation',challengeId:reuse.id,nickname,avatarUrl,createTime,message:reuse.message},state,context);
 }
 if(state.step==='mobileFinal'||state.step==='phoneReuseConfirm'||state.step==='webAuthAccount'){
  const body=parseResponseEnvelope(response);
  const code=Number(body.code);
  if(state.step==='mobileFinal'&&code===8821)return rejectLogin(code,'网易云音乐要求安全验证，请先在网易云音乐客户端完成验证，再重新登录。',state,context);
  if(state.step==='mobileFinal'&&code===8860)return beginPhoneReuse(response,body,state,context);
  if((state.step==='mobileFinal'||state.step==='phoneReuseConfirm')&&code!==200&&![301,401,403].includes(code)){
   const message=sanitizedServiceMessage(body);
   if(message)return rejectLogin(code,message,state,context,true);
  }
  requireResponseCode(code,[]);
  const uid=responseAccountId(body);
  if(!uid)problem('AUTH_REQUIRED');
  if(state.step==='mobileFinal'||state.step==='phoneReuseConfirm')commitMobileCookies(response,state,context,uid);
  else commitWebCookies(response,state,context,uid);
  parseAccount(body,state,context);
  delete state.store.ursLoginToken;delete state.store.ursUpSmsChallenge;delete state.store.pendingPhoneReuse;
  state.store.sessionType=state.step==='webAuthAccount'?'Web':'Mobile';
  return done({authenticated:true,...profileData(body.profile||body.data?.profile)},state,context);
 }
 if(state.step==='homePodcast'){const body=parseResponse(response,state,context);if(String(body.program?.id)!==String(p.programId))problem('INVALID_RESPONSE');return done({tracks:[homeProgramTrack(body.program)],mediaType:'episode'},state,context);}
 if(state.step==='homeIntelligenceSeed'){
  let seed=null;
  try{const body=parseResponse(response,state,context),song=array(body.songs).find(value=>String(value.id)===String(p.songId));if(song)seed=trackData(song);}
  catch(error){if(!error.sourceCode||error.sourceCode==='CANCELLED')throw error;}
  return request('/api/playmode/intelligence/list',{songId:id(p.songId),type:'fromPlayOne',playlistId:id(p.playlistId),startMusicId:id(p.songId),count:1},context,{...state,step:'homeIntelligence',seed},'api');
 }
 if(state.step==='homeIntelligence'){const body=parseResponse(response,state,context);return done({tracks:[...(state.seed?[state.seed]:[]),...mapped(body.data,value=>trackData(value.songInfo||value.song||value))],mediaType:'music'},state,context);}
 if(state.step==='featureBindingsAccount'){const body=parseResponse(response,state,context);const profile=parseAccount(body,state,context);return featureRequest('/api/user/bindings/'+profile.userId,{},context,{...state,step:'feature'},'eapi');}
 let body;try{if(action==='qrStatus'||action==='qrKey'){body=parseResponseEnvelope(response);requireResponseCode(Number(body.code),action==='qrStatus'?[800,801,802,803]:[]);}else body=parseResponse(response,state,context,action==='removeDevice'?[401]:action==='alternateVersion'?[404]:[]);}catch(error){if(action==='accountProfile'&&!state.accountFallback)return featureRequest('/api/nuser/account/get',{},context,{...state,accountFallback:true},'eapi');if(state.mode==='weapi'&&!state.retriedEapi&&READ_FALLBACK.has(action))return request(state.wirePath,state.wireFields,context,{...state,mode:'eapi',retriedEapi:true},'eapi');throw error;}if(action==='removeDevice'&&Number(body.code)===401)problem('VERIFICATION_REQUIRED');if(WRITE_ACTIONS.has(action)&&Number(body.code)!==200)problem('INVALID_RESPONSE');let value;
 if(state.step==='podcastHomeFeatured')return featureRequest('/api/djradio/personalize/rcmd',{limit:12},context,{...state,featured:mapped(body.djRadios,podcastData)},'weapi','podcastHomePersonalized');
 if(state.step==='podcastHomePersonalized')return done({categories:state.categories,featured:state.featured,personalized:mapped(body.data,podcastData)},state,context);
 if(state.step==='podcastDetailPrograms'){const programs=programPage(body,p);return done({podcast:state.podcast,programs:programs.programs,hasMore:programs.hasMore,totalCount:programs.totalCount,nextOffset:integer(p.offset)+programs.fetchedCount},state,context);}
 switch(action){
  case 'alternateVersion':value=Number(body.code)===200?alternateVersionTrack(body,String(p.trackId)):null;break;
  case 'privateConversations':value=array(body.msgs).map(conversation);break;
  case 'officialConversations':{const data=object(body.data),records=parseJson(data.records,[]);if(!Array.isArray(records))problem('INVALID_RESPONSE');const conversations=records.map(record=>{const raw=object(object(record.userInfoVO).userInfoDetailList?.[0]),last=object(record.lastMsg);const contact=contacts(raw);if(!contact)return null;return {id:contact.id,fromUser:contact,toUser:null,lastMessageTime:integer(last.time,0,0,Number.MAX_SAFE_INTEGER),summary:text(last.briefText,20000),unreadCount:integer(record.msgCountVO?.unreadCount),isOfficialGroup:false};}).filter(Boolean);value={conversations,hasMore:data.more===true&&records.length>0,nextTime:records.at(-1)?.lastMsg?.time||-1};break;}
  case 'privateMessages':value=array(body.msgs).map(privateMessage).sort((a,b)=>a.time-b.time);break;
  case 'messageContacts':{const rows=requiredList(body.follow),values=[...new Map(rows.map(contacts).filter(Boolean).map(value=>[value.id,value])).values()],nextOffset=integer(p.offset)+rows.length,hasMore=rows.length>0&&(body.more??rows.length>=integer(p.pageSize||p.limit,100,1,100));value={contacts:values,hasMore:!!hasMore,nextOffset};break;}
  case 'listenTogetherStatus':value={isInRoom:body.data?.inRoom===true,room:body.data?.roomInfo?room(body.data.roomInfo):null,status:text(body.data?.status)||null};break;
  case 'createListenTogetherRoom':case 'acceptListenTogetherRoom':value=room(body.data?.roomInfo);break;
  case 'checkListenTogetherRoom':value={first:body.data?.joinable===true,second:text(body.data?.joinable?body.data?.status:body.data?.copywriting||body.data?.status)||null};break;
  case 'listenTogetherPlayback':value=togetherPlayback(object(body.data));break;
  case 'sendListenTogetherHeartbeat':value=body.data?.timeSpan==null?null:integer(body.data.timeSpan);break;
  case 'match':value=array(body.data?.result).filter(v=>v.song?.id).map(v=>{
   const song=trackData(v.song);
   return {id:song.trackId,name:song.title,artists:song.artists.map(a=>a.name),album:song.album.title,coverUrl:song.artworkUrl||null,durationMs:song.durationMs,startTimeMs:v.startTime==null?null:integer(v.startTime,0,0,Number.MAX_SAFE_INTEGER),
    ...(song.hasAlternateVersion?{hasAlternateVersion:true}:{})};
  });break;
  case 'accountProfile':{
   parseAccount(body,state,context);
   const raw=object(body.profile||body.data?.profile);
   return withAccountMembership(raw,profileData(raw),state,context);
  }
  case 'accountDetail':value={profile:profileData(body.profile),level:integer(body.level),listenSongs:body.listenSongs==null?null:integer(body.listenSongs),createDays:body.createDays==null?null:integer(body.createDays)};break;
  case 'accountPlaylists':{const rows=requiredList(body.playlist),nextOffset=integer(p.offset)+rows.length;value={playlists:mapped(rows,accountPlaylistData),hasMore:rows.length>0&&(body.more??rows.length>=Math.min(100,integer(p.limit,100,1,2000))),nextOffset};break;}
  case 'accountConnections':{const rows=requiredList(String(p.type).toLowerCase()==='followers'?body.followeds:body.follow),next=integer(p.offset)+rows.length;state.connectionPage={users:[...new Map(mapped(rows,profileData).map(user=>[user.id,user])).values()],hasMore:rows.length>0&&(body.more??rows.length>=Math.min(30,integer(p.pageSize||p.limit,30,1,100))),nextOffset:next};state.connectionArtistIndex=0;return resolveConnectionArtist(context,state);}
  case 'dailySongs':{const data=object(body.data),songs=requiredList(data.dailySongs);value={...scrub(body),tracks:mapped(songs,trackData),title:'每日推荐',description:'根据你的音乐口味生成，每日更新',creatorName:'网易云音乐',updatedAtMs:Date.now(),recommendations:mapped(data.recommendReasons,v=>({trackId:id(v.songId),reason:text(v.reason,1000)}))};break;}
  case 'intelligence':value={...scrub(body),tracks:mapped(body.data,value=>trackData(value.songInfo||value.song||value))};break;
  case 'privateFmModes':{const dsl=object(body.data?.crossPlatformResource?.dslData),sceneRoot=Array.isArray(dsl.currentSceneList)?dsl:Object.values(dsl).map(object).find(value=>Array.isArray(value.currentSceneList));const scenes=array(sceneRoot?.currentSceneList).filter(value=>typeof value.code==='string'&&value.code.trim()&&typeof value.title==='string'&&value.title.trim()).map(value=>({code:text(value.code,100),title:text(value.title,1000),cascadeMode:text(value.fmCascadeModeStr,1000)}));value={...scrub(body),scenes:[...new Map(scenes.map(value=>[value.code,value])).values()]};break;}
  case 'personalRadio':value={...scrub(body),tracks:mapped(body.data,trackData)};break;
  case 'searchSuggestions':{const result=object(body.result),types={songs:'track',artists:'artist',albums:'album',playlists:'playlist'};value={items:Object.keys(types).flatMap(key=>mapped(result[key],item=>({type:types[key],id:id(item.id),name:nonempty(item.name,1000)})))};break;}
  case 'search':{const result=object(body.result),rows=requiredList(result.djRadios),count=integer(result.djRadiosCount||result.djRadioCount||result.count,integer(p.offset)+rows.length),more=result.hasMore??result.more??(count>integer(p.offset)+rows.length||rows.length>=integer(p.limit,30,1,100));value={podcasts:mapped(rows,podcastData),hasMore:!!more&&rows.length>0,totalCount:count,fetchedCount:rows.length};break;}
  case 'searchDiscovery':value={categories:searchCategories(),recommendations:mapped(body.result,v=>({id:id(v.id),name:text(v.name),artworkUrl:artwork(v.picUrl||v.coverImgUrl)||null,copywriter:nullableText(v.copywriter),creatorNickname:nullableText(v.creator?.nickname)}))};break;
  case 'cloudSongs':value=cloudPage(body,p);break;
  case 'podcasts':value=mapped(requiredList(body.djRadios),podcastData);break;
  case 'subscribedPodcasts':value=podcastPage(body,p,true);break;
  case 'createdPodcasts':value=createdPodcastPage(body,p.cursor);break;
  case 'podcastHome':{const categories=mapped(body.categories,v=>({id:id(v.id),name:text(v.name)||'Podcast',picUrl:artwork(v.pic96x96Url||v.pic56x56Url)||null}));return featureRequest('/api/djradio/recommend/v1',{},context,{...state,categories},'weapi','podcastHomeFeatured');}
  case 'podcastDetail':{
   const radioId=id(p.id||p.radioId),podcast=podcastData(body.data);
   if(p.kind==='voiceCollection'&&podcast.id!==radioId)problem('INVALID_RESPONSE');
   return featureRequest('/api/dj/program/byradio',{radioId,offset:integer(p.offset),limit:integer(p.limit,50,1,50),asc:false},context,{...state,podcast},'weapi','podcastDetailPrograms');
  }
  case 'podcastProgram':value=programData(body.program);if(value.id!==String(p.id||p.programId)||!value.mainSongId)problem('INVALID_RESPONSE');break;
  case 'podcastPrograms':value=programPage(body,p);break;
  case 'userPlayRecords':value=mapped(requiredList(p.allTime?body.allData:body.weekData),v=>({song:accountSongData(v.song),playCount:nonnegative(v.playCount),score:nonnegative(v.score)}));break;
  case 'recentSongs':{
   const unique=new Map();
   const songs=mapped(body.data?.list,record=>{
    if(!record?.data)return null;
    const song=accountSongData(record.data,record.playTime);
    return song.name.trim()?song:null;
   });
   for(const song of songs){const old=unique.get(song.id);if(!old||Number(song.playedAt)>Number(old.playedAt))unique.set(song.id,song);}
   value=[...unique.values()].slice(0,integer(p.limit,100,1,100));break;
  }
  case 'listeningStatsSummary':value={totalSeconds:requiredNumber(statsData(body).totalDuration)};break;
  case 'listeningStatsReport':value=statsReport(body,p);break;
  case 'listeningStatsYears':value=statsYears(body);break;
  case 'songWiki':{
   value=songWikiData(body);
   const trackIds=[...new Set(value.similarSongs.map(song=>song.id))].slice(0,100);
   if(!trackIds.length)break;
   const lookup=detailRequest(trackIds,context,{...state,step:'songWikiTrackDetails',wiki:value});
   lookup.request.errorResponse=true;
   return lookup;
  }
  case 'phoneBinding':value={first:body.data?.bind===true,second:text(body.data?.number)||null};break;
  case 'protection':value=body.data===true;break;
  case 'devices':value=array(body.data?.userDeviceList).filter(v=>v.deviceKey).map(v=>({key:text(v.deviceKey),name:text(v.deviceName),region:text(v.loginPlace||v.region),lastActiveTime:integer(v.lastActiveTime,0,0,Number.MAX_SAFE_INTEGER),current:v.ifLoginDevice===true,os:text(v.os)})).sort((a,b)=>Number(b.current)-Number(a.current));break;
  case 'authorizations':value={records:array(body.data?.records).filter(v=>v.clientId).map(v=>({clientId:text(v.clientId),name:text(v.clientName||v.appName||v.name),description:text(v.description)})),cursor:text(body.data?.page?.cursor)||null,more:body.data?.page?.more===true};break;
  case 'bindings':value=array(body.bindings||body.data?.bindings).map(v=>{const info=parseJson(v.tokenJsonStr,{});return {type:integer(v.type),bound:true,displayName:text(info.nickname||info.screen_name||info.name)};});break;
  case 'recordPlaybackStart':case 'recordPlaybackDuration':value={httpAccepted:true,httpStatus:integer(response.status),code:integer(body.code),message:null,exceptionType:null,failureReason:null,endpoint:API+'/eapi/feedback/weblog'};break;
  case 'qrKey':value={key:text(body.unikey||body.data?.unikey),url:'https://music.163.com/login?codekey='+encodeURIComponent(body.unikey||body.data?.unikey||'')};if(!value.key)problem('INVALID_RESPONSE');break;
  case 'qrStatus':if(Number(body.code)===803){const owner=responseCookies(response).get('MUSIC_U');if(!owner)problem('AUTH_REQUIRED');clearAccountFields(state.store);state.store.cookie='';mergeCookies(state.store,response,context);if(authKey(context,state.store)!==owner)problem('AUTH_REQUIRED');state.store.sessionType='Web';}value={code:integer(body.code),authenticated:Number(body.code)===803&&authenticated(context,state.store)};break;
  default:value=WRITE_ACTIONS.has(action)||['authorizePcQrLogin','cancelPcQrLogin'].includes(action)?true:scrub(body);break;
 }
 return done(publicIdentities(value),state,context);
}

function resolveConnectionArtist(context,state){const users=state.connectionPage.users;while(state.connectionArtistIndex<users.length){const user=users[state.connectionArtistIndex];if(user.hasVerifiedIdentity&&!user.artistId)return request('/api/v1/user/detail/'+id(user.id),{},context,{...state,step:'connectionArtist'},'eapi');state.connectionArtistIndex++;}return done(state.connectionPage,state,context);}

function searchCategories(){return [{id:'charts',title:'排行榜',kind:'playlist'},{id:'podcasts',title:'播客',kind:'podcasts'},...CATEGORIES.filter(value=>!['全部','轻音乐','怀旧','治愈'].includes(value)).map(value=>({id:value,title:value,kind:'playlist'}))];}

function parsePcQr(value){const raw=text(value,8192).trim(),match=raw.match(/^(https?):\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i);if(!match||!/^music\.163\.com(?::(?:80|443))?$/i.test(match[2])||!['/login','/login/','/st/platform/scanlogin','/st/platform/scanlogin/'].includes(match[3]))return null;const fields={};for(const pair of String(match[4]||'').split('&')){if(!pair.trim())continue;const at=pair.indexOf('='),name=decodeLink(at<0?pair:pair.slice(0,at)),entry=decodeLink(at<0?'':pair.slice(at+1));if(name==null||entry==null)return null;(fields[name]??=[]).push(entry);}const key=fields.codekey?.find(value=>value.trim());if(!key||key.length>2048)return null;const trace=fields.login_traceId?.find(value=>value.trim());if(trace&&trace.length>2048)return null;return {key,clientTraceId:trace||null,rawValue:raw};}

const CORE=['links.resolve','catalog.search','catalog.track','catalog.tracks','album.get','album.tracks','artist.get','artist.tracks','artist.albums','playlist.get','playlist.tracks','feed.home','feed.discover','account.get','library.likedTracks','library.createdPlaylists','library.savedPlaylists','library.savedAlbums','library.followedArtists','track.liked','track.like','collection.saved','collection.save','playlist.create','playlist.update','playlist.delete','playlist.addTracks','playlist.removeTracks','playlist.reorderTracks','playback.resolve','playback.qualities'];
function guard(fn,cleanup){
 try{return fn();}catch(error){
  const code=error?.sourceCode||'INVALID_RESPONSE',storage=cleanup?.();
  return withDiagnostic(storage?{result:{status:'failed',code},storage}:{error:code},error);
 }
}
function failedFeatureResumeStorage(params,context){
 const frame=params?.parameters?.$continuation?.state;
 if(typeof frame?.key!=='string')return null;
 let feature;
 try{feature=featureParams(params);}catch(_){return null;}
 return failedFeaturePlanStorage(context,feature,frame.nonce,frame.key);
}
const plugin={
 onResponse(operation,response,state,context){
  if(state?.step==='accountMembership')return guard(()=>respondAccountMembership(response,state,context));
  if(operation==='feature.invoke'){
   return guard(()=>respondFeature(response,state,context),()=>failedFeaturePlanStorage(context,state?.params,state?.nonce));
  }
  return guard(()=>respondCore(operation,response,state,context));
 }
};
for(const operation of CORE)plugin[operation]=(params,context)=>guard(()=>startCore(operation,params,context));
plugin['feature.invoke']=(params,context)=>guard(()=>startFeature(params,context),()=>failedFeatureResumeStorage(params,context));
globalThis.sourcePlugin=plugin;

})();
