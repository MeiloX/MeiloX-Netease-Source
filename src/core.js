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
