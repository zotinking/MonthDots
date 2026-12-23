// Scriptable • MonthDots • 앱에서 실행하면 설정, 위젯에서는 달력
const VERSION='1.0.0'
const NOTES='홈 화면 새로고침 · 갱신 시각과 주기 · GitHub 업데이트와 복원'
const SOURCE='https://raw.githubusercontent.com/zotinking/MonthDots/main/MonthDots.js'
function inspectCode(s){
  const m=typeof s==='string' && s.match(/^const VERSION='(\d{1,5}\.\d{1,5}\.\d{1,5})'\r?$/m)
  if(!m || !s.includes('// Scriptable • MonthDots') || !s.trim().endsWith('Script.complete()') || s.length<4000 || s.length>500000)
    throw Error('MonthDots 파일이 완전하지 않아 설치를 중단했습니다.')
  const note=s.match(/^const NOTES='([^'\n]*)'/m)
  return {version:m[1],notes:note?note[1].slice(0,240):''}
}
function compare(a,b){
  const x=a.split('.').map(Number),y=b.split('.').map(Number)
  return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]
}
function checkedWrite(manager,file,text){
  manager.writeString(file,text)
  if(manager.readString(file)!==text) throw Error('저장 결과가 일치하지 않습니다.')
}
function install(manager,target,backup,old,code){
  inspectCode(code)
  if(inspectCode(old).version!==VERSION || manager.readString(target)!==old)
    throw Error('현재 파일이 변경되었습니다. 다시 실행해 주세요.')
  checkedWrite(fm,backup,old)
  try{checkedWrite(manager,target,code)}
  catch(e){
    checkedWrite(manager,target,old)
    throw Error('저장 실패로 원본을 복구했습니다. '+e)
  }
}
async function changeVersion(restore){
  const backup=fm.joinPath(fm.libraryDirectory(),'MonthDots-'+encodeURIComponent(Script.name())+'.backup.txt')
  let code
  if(restore){
    if(!fm.fileExists(backup)) throw Error('아직 백업이 없습니다. 다음 업데이트 직전에 자동으로 생성됩니다.')
    code=fm.readString(backup)
  }else{
    const req=new Request(SOURCE+'?t='+Date.now())
    req.timeoutInterval=15
    req.onRedirect=()=>null
    code=await req.loadString()
    if(req.response.statusCode!==200) throw Error('GitHub에서 배포 파일을 가져오지 못했습니다. HTTP '+req.response.statusCode)
  }
  const info=inspectCode(code)
  if(!restore && compare(info.version,VERSION)<=0){
    await sheet('현재 버전 v'+VERSION,[],'설치할 새 버전이 없습니다.','확인')
    return false
  }
  const target=module.filename
  if(!target || !target.endsWith('/'+Script.name()+'.js')) throw Error('실행 중인 파일 경로를 확인할 수 없습니다.')
  const manager=fm.isFileStoredIniCloud(target)?FileManager.iCloud():fm
  if(manager!==fm) await manager.downloadFileFromiCloud(target)
  const old=manager.readString(target)
  const action=restore?'백업으로 복원':'업데이트 설치'
  if(await sheet('v'+VERSION+' → v'+info.version,[action],
    (restore?'이 기기의 백업':'GitHub · zotinking/MonthDots')+'\n'+info.notes+'\n현재 코드를 백업하고 교체합니다. 캘린더 선택과 설정은 유지됩니다.','취소')!==0) return false
  install(manager,target,backup,old,code)
  await sheet('v'+info.version+' 저장 완료',[],'스크립트 목록에서 MonthDots를 다시 실행하세요.','확인')
  return true
}
const fm=FileManager.local()
const path=fm.joinPath(fm.libraryDirectory(),'MonthDots-settings-v2.json')
const defaults={ids:null,combine:true,allDay:true,timed:true,limit:0,background:0,font:24,dot:6,line:3,weekend:true,today:true,minutes:15,clock:true,button:true}
const backgrounds=['#111113','#000000','#101C30','#12261F']
let opt={...defaults}
function save(change){
  const next={...opt,...change}
  fm.writeString(path,JSON.stringify(next))
  opt=next
}
function selected(list){
  if(Array.isArray(opt.ids)) return list.filter(c=>opt.ids.includes(c.identifier))
  const names=(args.widgetParameter||'').split('|').map(s=>s.trim()).filter(Boolean)
  return list.filter(c=>!names.length||names.includes(c.title))
}
async function sheet(title,items,message='',cancel='뒤로'){
  const a=new Alert()
  a.title=title
  if(message) a.message=message
  for(const s of items) a.addAction(s)
  a.addCancelAction(cancel)
  return await a.presentSheet()
}
function item(table,title,sub,action,mark,shade){
  const r=new UITableRow()
  r.height=sub?66:50
  r.dismissOnSelect=false
  if(mark){
    const cell=r.addText(mark)
    cell.titleColor=shade
    cell.titleFont=Font.systemFont(21)
    cell.widthWeight=11
  }
  const cell=sub?r.addText(title,sub):r.addText(title)
  cell.widthWeight=89
  if(action) r.onSelect=action
  table.addRow(r)
}
async function picker(){
  const list=await Calendar.forEvents()
  if(!list.length) throw Error('Scriptable의 캘린더 전체 접근 권한을 확인하세요.')
  const t=new UITable()
  function paint(){
    t.removeAllRows()
    const ids=new Set(selected(list).map(c=>c.identifier))
    item(t,'표시할 캘린더  ·  '+ids.size+' / '+list.length,'누르면 자동 저장됩니다. 닫으면 메뉴로 돌아갑니다.')
    function commit(next){save({ids:next});paint();t.reload()}
    item(t,'전체 선택','',()=>commit(list.map(c=>c.identifier)))
    item(t,'전체 해제','',()=>commit([]))
    for(const c of list){
      const id=c.identifier, on=ids.has(id)
      const sub=list.filter(v=>v.title===c.title).length>1?'식별 번호 끝자리  '+id.slice(-6):''
      item(t,c.title,sub,()=>{
        const next=new Set(selected(list).map(v=>v.identifier))
        if(next.has(id)) next.delete(id)
        else next.add(id)
        commit([...next])
      },on?'●':'○',c.color)
    }
  }
  paint()
  await t.present()
}
async function preferences(title,rows){
  const t=new UITable()
  t.showSeparators=true
  function paint(){
    t.removeAllRows()
    item(t,title,'항목을 눌러 값을 변경하세요. 변경 즉시 저장됩니다.')
    for(const [key,label,options,labels] of rows){
      const values=options||[true,false], names=labels||(options?values.map(String):['켜짐','꺼짐'])
      const i=values.indexOf(opt[key])
      item(t,label,names[i],()=>{
        save({[key]:values[(i+1)%values.length]})
        paint()
        t.reload()
      })
    }
  }
  paint()
  await t.present()
}
async function setup(){
  while(true){
    const summary=opt.ids===null?'기본값 · 전체 캘린더':opt.ids.length+'개 선택'
    const n=await sheet('월간 위젯 설정',['표시할 캘린더 · '+summary,'일정 새로고침 및 미리보기','일정 표시 설정','글자와 색상 표시','배경 변경','자동 갱신 · '+opt.minutes+'분','업데이트 및 복원'], 'MonthDots v'+VERSION+'  ·  자동 저장','닫기')
    if(n<0) return
    try{
      if(n===0) await picker()
      if(n===1) await (await month(new Date())).presentLarge()
      if(n===2) await preferences('일정 표시 설정',[
        ['combine','다른 캘린더의 동일 일정 합치기'],['allDay','종일 일정 표시'],['timed','시간 지정 일정 표시'],
        ['limit','하루 최대 일정 줄 수',[0,1,2,3,4,5],['자동 · 남는 공간에 맞춤','1줄','2줄','3줄','최대 4줄','최대 5줄']]
      ])
      if(n===3) await preferences('글자와 색상 표시',[
        ['font','일정 글자 크기 (px)',[20,22,24,26]],['dot','색상 점 지름 (px)',[4,5,6,7,8]],
        ['line','종일 일정 색상선 두께 (px)',[2,3,4]],['weekend','주말 색상 구분'],['today','오늘 날짜 테두리']
      ])
      if(n===4){
        const i=await sheet('배경 변경',['차콜','블랙','네이비','포레스트'].map((s,j)=>(j===opt.background?'✓  ':'')+s))
        if(i>=0) save({background:i})
      }
      if(n===5) await preferences('갱신 설정 · 실제 시각은 iOS에서 결정',[
        ['minutes','자동 갱신 요청 간격',[15,30,60,120],['15분','30분','1시간','2시간']],
        ['clock','마지막 일정 조회 시각'],['button','홈 화면 새로고침 버튼']
      ])
      if(n===6){
        const k=await sheet('MonthDots v'+VERSION,['GitHub 업데이트 확인','이전 버전 복원','버전 정보'],NOTES)
        if(k===2) await sheet('v'+VERSION,[],NOTES+'\nGitHub · zotinking/MonthDots · main','확인')
        if((k===0||k===1) && await changeVersion(k===1)) return
      }
    }catch(e){await sheet('설정 확인',[],String(e),'확인')}
  }
}
function merge(events) {
  const groups = new Map(), rows = []
  for (const e of events) {
    const title = (e.title || '').trim().replace(/\s+/g,' ')
    const start = +e.startDate, end = +e.endDate, all = !!e.isAllDay
    const key = JSON.stringify([title,start,end,all])
    const cal = e.calendar
    if (!groups.has(key)) groups.set(key,[])
    const bucket = groups.get(key)
    let row = opt.combine && title && cal.identifier && bucket.find(r => !r.colors.has(cal.identifier))
    if (!row) {
      row = {title:title || '(제목 없음)',start,end,all,colors:new Map()}
      bucket.push(row)
      rows.push(row)
    }
    row.colors.set(cal.identifier,cal.color)
  }
  return rows
}
async function month(now) {
  const y=now.getFullYear(), m=now.getMonth()
  const day=i=>new Date(y,m,i)
  const offset=day(1).getDay(), count=new Date(y,m+1,0).getDate()
  const weeks=Math.ceil((count+offset)/7)
  const calendars=selected(await Calendar.forEvents())
  const empty=Array.isArray(opt.ids)&&opt.ids.length===0
  if(!calendars.length&&!empty) throw Error('캘린더 접근 권한과 표시할 캘린더를 확인하세요.')
  const raw=empty?[]:await CalendarEvent.between(day(1),day(count+1),calendars)
  const events=merge(raw.filter(e=>e.isAllDay?opt.allDay:opt.timed))
  const w=new ListWidget(), ctx=new DrawContext()
  const W=1134,H=1182,X=160,top=155,step=Math.floor((H-top-14)/weeks)
  const slots=Math.min(opt.limit||99,Math.floor((step-57)/35))
  // 1320px 폭 아이폰의 대형 위젯에 맞춘 픽셀 좌표
  ctx.size=new Size(W,H)
  ctx.respectScreenScale=false
  ctx.opaque=true
  const color=c=>typeof c==='string'?new Color(c):c
  function rect(x,y,b,h,c){
    ctx.setFillColor(color(c))
    ctx.fillRect(new Rect(x,y,b,h))
  }
  function label(t,x,y,b,size,c,center=false,bold=false){
    ctx.setFont(bold?Font.boldSystemFont(size):Font.systemFont(size))
    ctx.setTextColor(color(c))
    if(center) ctx.setTextAlignedCenter()
    else ctx.setTextAlignedLeft()
    ctx.drawTextInRect(String(t),new Rect(Math.round(x),Math.round(y),b,Math.ceil(size*1.32)))
  }
  // 한글과 공백의 폭을 따로 계산하고 긴 제목은 칸 안에서만 자른다.
  function fit(s,width){
    let units=0
    const chars=[]
    for(const ch of s){
      const u=ch===' '?0.30:/[ilI.,:!|()[\]'-]/.test(ch)?0.36:
        /[MW@]/.test(ch)?0.94:/[A-Z]/.test(ch)?0.71:ch.charCodeAt(0)<128?0.59:1
      units+=u
      chars.push([ch,units])
      if(units*(opt.font-1)>width) break
    }
    const size=units*opt.font>width && units*(opt.font-1)<=width?opt.font-1:opt.font
    return [chars.filter(v=>v[1]*size<=width).map(v=>v[0]).join('').trim(),size]
  }
  const ink='#FFFFFF',days='일월화수목금토'
  const tone=(i,c)=>!opt.weekend?c:i===0?'#FF607B':i===6?'#278AFF':c
  rect(0,0,W,H,backgrounds[opt.background])
  label(y+'년 '+(m+1)+'월 '+now.getDate()+'일 '+days[now.getDay()]+'요일',58,29,980,40,ink,false,true)
  for(let i=0;i<7;i++) label(days[i],7+i*X,102,X,26,tone(i,'#B9B9C1'),true)
  const cuts=Array.from({length:count+1},(_,i)=>+day(i+1))
  const spans=events.map(e=>{
    const a=cuts.findIndex((t,i)=>i<count && cuts[i+1]>e.start)
    let b=count-1
    while(b>=0 && cuts[b]>=Math.max(e.end,e.start+1)) b--
    return {...e,a,b,bar:e.all || b>a || e.start<cuts[0] || e.end>cuts[count]}
  }).filter(e=>e.a>=0 && e.b>=e.a).sort((a,b)=>Number(b.bar)-Number(a.bar)||a.start-b.start||b.end-a.end)
  for(let week=0;week<weeks;week++){
    const first=week*7-offset, base=top+week*step
    rect(0,base-6,W,1,'#303034')
    const grid=Array.from({length:7},()=>[]),extra=Array(7).fill(0)
    for(const e of spans){
      const l=Math.max(0,e.a-first), r=Math.min(6,e.b-first)
      if(l>r) continue
      let lane=0
      while(lane<slots && grid.slice(l,r+1).some(col=>col[lane])) lane++
      for(let i=l;i<=r;i++){
        if(lane===slots) extra[i]++
        else grid[i][lane]=e
      }
      if(lane===slots) continue
      const x=9+l*X,b=(r-l+1)*X-4, yy=base+56+lane*35
      const colors=[...e.colors.values()].slice(0,6)
      let pad=1
      if(e.bar){
        rect(x,yy,b,32,'#242427')
        for(const c of colors){
          rect(x+pad,yy,opt.line,32,c)
          rect(x+b-pad-opt.line,yy,opt.line,32,c)
          pad+=opt.line+1
        }
      }else{
        // 최대 3개씩 세로 정렬, 4~6개는 두 열로 표시
        for(let j=0;j<colors.length;j++){
          const col=Math.floor(j/3), rows=Math.min(3,colors.length-col*3)
          const dy=15-opt.dot/2+(j%3-(rows-1)/2)*(opt.dot+2)
          ctx.setFillColor(colors[j])
          ctx.fillEllipse(new Rect(x+pad+col*(opt.dot+2),yy+dy,opt.dot,opt.dot))
        }
        pad+=opt.dot+(Math.ceil(colors.length/3)-1)*(opt.dot+2)
      }
      const space=b-pad-(e.bar?pad:0)-4
      const [text,size]=fit(e.title,space)
      label(text,x+pad+2,yy+(25-size)/2,space,size,'#E6E6EB')
    }
    for(let i=0;i<7;i++){
      const n=first+i+1,x=7+i*X
      if(n<1 || n>count) continue
      if(opt.today && n===now.getDate()){
        ctx.setStrokeColor(new Color(ink))
        ctx.setLineWidth(2)
        ctx.strokeEllipse(new Rect(x+44,base+5,72,45))
      }
      label(n,x,base+5,X,37,tone(i,ink),true,true)
      if(extra[i]) label('+'+extra[i],x+116,base+14,44,20,'#B9B9C4',true)
    }
  }
  const stamp=[now.getHours(),now.getMinutes()].map(v=>String(v).padStart(2,'0')).join(':')
  w.setPadding(0,0,0,0)
  let button=false
  if(opt.button && typeof w.addStack==='function'){
    const row=w.addStack()
    if(typeof row.addRefreshButton==='function'){
      row.layoutHorizontally()
      row.setPadding(3,0,0,18)
      row.addSpacer()
      row.addRefreshButton('↻')
      w.addSpacer()
      button=true
    }
  }
  if(opt.clock) label(stamp,button?792:932,38,132,28,'#C0C0C8',true)
  w.backgroundImage=ctx.getImage()
  w.refreshAfterDate=new Date(+now+opt.minutes*60*1000)
  w.url='calshow:'+Math.floor(+now/1000-978307200)
  return w
}
try{
  if(fm.fileExists(path)) opt={...defaults,...JSON.parse(fm.readString(path))}
  if(config.runsInWidget) Script.setWidget(await month(new Date()))
  else await setup()
}catch(error){
  const msg=String(error)
  if(config.runsInWidget){
    const widget=new ListWidget()
    widget.addText('MonthDots 설정 확인')
    widget.addSpacer(10)
    widget.addText(msg)
    Script.setWidget(widget)
  }else await sheet('MonthDots',[],msg,'확인')
}
Script.complete()
