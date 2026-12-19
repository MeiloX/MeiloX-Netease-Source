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
