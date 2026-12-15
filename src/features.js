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
  case 'officialConversations':{const data=object(body.data),records=parseJson(data.records,[]);if(!Array.isArray(records))problem('INVALID_RESPONSE');const conversations=records.map(record=>{const raw=object(object(record.userInfoVO).userInfoDetailList?.[0]),last=object(record.lastMsg);let contact=contacts(raw);if(!contact)return null;if(last.noticeAccountFlag&&last.noticeAccount)contact={...contact,nickname:text(last.noticeAccount.name)||contact.nickname,avatarUrl:artwork(last.noticeAccount.avatarUrl)||contact.avatarUrl,remarkName:null};return {id:contact.id,fromUser:contact,toUser:null,lastMessageTime:integer(last.time,0,0,Number.MAX_SAFE_INTEGER),summary:text(last.briefText,20000),unreadCount:integer(record.msgCountVO?.unreadCount),isOfficialGroup:false};}).filter(Boolean);value={conversations,hasMore:data.more===true&&records.length>0,nextTime:records.at(-1)?.lastMsg?.time||-1};break;}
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
