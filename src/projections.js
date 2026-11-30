function nullableText(value){return text(value).trim()||null;}
function profileData(value){const v=object(value);if(!v.userId&&!v.id)problem('INVALID_RESPONSE');const artist=identifier(v.artistId);return {id:id(v.userId||v.id),nickname:text(v.nickname)||'NetEase user',avatarUrl:artwork(v.avatarUrl)||null,backgroundUrl:artwork(v.backgroundUrl)||null,signature:nullableText(v.signature),follows:v.follows==null?null:integer(v.follows),followers:v.followeds==null?null:integer(v.followeds),eventCount:v.eventCount==null?null:integer(v.eventCount),playlistCount:v.playlistCount==null?null:integer(v.playlistCount),playlistSubscribedCount:v.playlistBeSubscribedCount==null?null:integer(v.playlistBeSubscribedCount),artistId:artist,hasVerifiedIdentity:!!artist||v.authStatus===1||integer(v.userType)>0||integer(v.mainAuthType?.type)>0||array(v.allAuthTypes).some(auth=>integer(auth.type)>0)};}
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
