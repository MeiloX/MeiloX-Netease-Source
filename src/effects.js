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
