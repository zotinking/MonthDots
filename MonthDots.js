// Scriptable • MonthDots • 앱에서 실행하면 설정, 위젯에서는 달력
const VERSION='1.1.3'
const NOTES='날짜 영역 v1.1.1 복원 · 중복 종일 일정 배경을 위아래로 분할'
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
const defaults={ids:null,combine:true,allDay:true,tint:true,timed:true,limit:0,background:0,font:24,dot:6,line:3,weekend:true,today:true,minutes:15,clock:true,button:true}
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
        ['font','일정 글자 크기 (기준값)',[20,22,24,26]],['dot','색상 점 지름 (기준값)',[4,5,6,7,8]],
        ['tint','종일 일정 배경',[true,false],['캘린더 색 채우기','양쪽 색상선']],
        ['line','종일 일정 색상선 두께 (기준값)',[2,3,4]],['weekend','주말 색상 구분'],['today','오늘 날짜 테두리']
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
  // 모든 크기는 포인트. 대형 위젯 378 × 394pt 기준, 좌우 여백 포함.
  const w=new ListWidget()
  w.setPadding(0,0,0,0)
  w.spacing=0
  w.backgroundColor=new Color(backgrounds[opt.background])
  const screen=Device.screenSize()
  const sw=Math.min(screen.width,screen.height)
  const bounds=sw>=440?[378,394]:sw>=428?[364,382]:sw>=414?[348,357]:
    sw>=390?[338,354]:sw>=375?[321,324]:[292,311]
  const W=bounds[0]-6,H=bounds[1]-6,unit=W/7
  const ink='#FFFFFF',days='일월화수목금토'
  const tone=(i,c)=>!opt.weekend?c:i===0?'#FF607B':i===6?'#338AFF':c
  function stack(p,width,height,vertical=false){
    const a=p.addStack()
    a.size=new Size(width,height)
    a.spacing=0
    if(vertical) a.layoutVertically()
    else a.layoutHorizontally()
    a.centerAlignContent()
    return a
  }
  function text(p,t,size,col,bold=false){
    const a=p.addText(String(t))
    a.font=bold?Font.boldSystemFont(size):Font.systemFont(size)
    a.textColor=new Color(col)
    a.lineLimit=1
    a.minimumScaleFactor=0.96
    return a
  }
  function solid(p,width,height,c,radius=0){
    const a=stack(p,width,height)
    a.backgroundColor=c
    a.cornerRadius=radius
    a.addSpacer()
  }
  // 날짜와 새로고침 버튼은 요일 행과 분리
  w.addSpacer(2)
  const head=stack(w,W,36)
  head.addSpacer(15)
  text(head,y+'년 '+(m+1)+'월 '+now.getDate()+'일 '+days[now.getDay()]+'요일',13.5,ink,true)
  head.addSpacer()
  if(opt.clock){
    text(head,[now.getHours(),now.getMinutes()].map(v=>String(v).padStart(2,'0')).join(':'),10,'#C6C6CE')
    head.addSpacer(7)
  }
  if(opt.button && typeof head.addRefreshButton==='function') head.addRefreshButton('↻')
  head.addSpacer(15)
  const dow=stack(w,W,13)
  for(let i=0;i<7;i++){
    const cell=stack(dow,unit,13)
    cell.addSpacer()
    text(cell,days[i],9,tone(i,'#BDBDC5'))
    cell.addSpacer()
  }
  const weekH=Math.floor((H-51)*3/weeks)/3
  const rowH=11.5
  const slots=Math.min(opt.limit||99,Math.max(1,Math.floor((weekH-18)/rowH)))
  const font=opt.font/3+0.25
  function title(s,width){
    let used=0,out=''
    for(const ch of s){
      const u=ch===' '?0.3:/[ilI.,:!|()[\]'-]/.test(ch)?0.36:
        /[MW@]/.test(ch)?0.95:/[A-Z]/.test(ch)?0.72:ch.charCodeAt(0)<128?0.60:1
      used+=u*font
      if(used>width) break
      out+=ch
    }
    return out.trim()||'…'
  }
  function palette(c){
    const hex=String(c.hex||'').replace(/^#/,'').slice(0,6)
    if(!/^[0-9a-f]{6}$/i.test(hex)) return [new Color('#303039'),'#FFFFFF']
    const rgb=hex.match(/../g).map(h=>parseInt(h,16))
    const tint=rgb.map(v=>Math.round(v*0.62+255*0.38).toString(16).padStart(2,'0')).join('')
    return [new Color('#'+hex,0.22),'#'+tint]
  }
  function eventCell(row,e,width){
    row.addSpacer(0.8)
    const box=stack(row,width-1.6,rowH-0.6)
    const colors=[...e.colors.values()].slice(0,6)
    const line=opt.line/3,dot=opt.dot/3
    const edge=colors.length*(line+0.35)
    function bars(seq){
      for(const c of seq){
        solid(box,line,rowH-0.6,c)
        box.addSpacer(0.35)
      }
    }
    let left=0,right=0
    const filled=e.all && opt.tint
    const outlined=e.bar && !filled
    let fg='#DEDEE4'
    if(filled){
      if(colors.length===1){
        const pair=palette(colors[0])
        box.backgroundColor=pair[0]
        fg=pair[1]
      }else{
        // 캘린더별 가로 띠를 한 행 안에 배치하고 제목은 한 번만 표시
        const bands=new LinearGradient()
        bands.startPoint=new Point(0.5,0)
        bands.endPoint=new Point(0.5,1)
        const stops=[],positions=[],n=colors.length
        colors.forEach((c,i)=>{
          const tint=new Color(palette(c)[0].hex,0.39)
          stops.push(tint,tint)
          positions.push(i===0?0:i/n+0.0001,i===n-1?1:(i+1)/n-0.0001)
        })
        bands.colors=stops
        bands.locations=positions
        box.backgroundGradient=bands
        fg='#FFFFFF'
      }
      box.cornerRadius=(rowH-0.6)/2
      left=right=1.6
      box.addSpacer(left)
    }
    if(outlined){
      box.backgroundColor=new Color('#252529')
      bars(colors)
      left=right=edge
    }else if(!filled){
      const gap=0.55
      for(let j=0;j<colors.length;j+=3){
        const group=colors.slice(j,j+3)
        const column=stack(box,dot,group.length*(dot+gap)-gap,true)
        column.spacing=gap
        for(const c of group) solid(column,dot,dot,c,dot/2)
        box.addSpacer(gap)
        left+=dot+gap
      }
    }
    box.addSpacer(0.8)
    const room=width-1.6-left-right-1.6
    const label=stack(box,room,rowH-0.6)
    text(label,title(e.title,room),font,fg)
    box.addSpacer(0.8)
    if(filled) box.addSpacer(right)
    if(outlined) bars(colors.slice().reverse())
    row.addSpacer(0.8)
  }
  const cuts=Array.from({length:count+1},(_,i)=>+day(i+1))
  const spans=events.map(e=>{
    const a=cuts.findIndex((t,i)=>i<count && cuts[i+1]>e.start)
    let b=count-1
    while(b>=0 && cuts[b]>=Math.max(e.end,e.start+1)) b--
    return {...e,a,b,bar:e.all || b>a || e.start<cuts[0] || e.end>cuts[count]}
  }).filter(e=>e.a>=0 && e.b>=e.a).sort((a,b)=>Number(b.bar)-Number(a.bar)||a.start-b.start||b.end-a.end)
  for(let week=0;week<weeks;week++){
    const first=week*7-offset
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
    }
    solid(w,W,0.5,new Color('#303034'))
    const dates=stack(w,W,17)
    for(let i=0;i<7;i++){
      const n=first+i+1
      const cell=stack(dates,unit,17)
      if(n<1 || n>count){cell.addSpacer();continue}
      // 양쪽 가변 여백이 숫자를 압축하지 않도록 글자 영역을 독립시킨다.
      const width=28, side=(unit-width)/2
      cell.addSpacer(side)
      const badge=stack(cell,width,16)
      if(opt.today && n===now.getDate()){
        badge.borderColor=new Color(ink)
        badge.borderWidth=0.7
        badge.cornerRadius=8
      }
      const digits=String(n)
      const inset=digits.length===1?10:6
      badge.addSpacer(inset)
      const number=text(badge,digits,12.5,tone(i,ink),true)
      number.minimumScaleFactor=0.85
      if(extra[i]){
        const more=stack(cell,side,16)
        const countText=text(more,'+'+extra[i],6.5,'#C5C5CE')
        countText.minimumScaleFactor=0.65
      }else cell.addSpacer(side)
    }
    // 같은 행의 연속 날짜를 하나의 스택으로 묶어 주 경계에서만 분할
    let drawn=0
    for(let lane=0;lane<slots;lane++){
      if(!grid.some(col=>col[lane])) break
      const row=stack(w,W,rowH)
      for(let i=0;i<7;){
        const e=grid[i][lane]
        let end=i+1
        while(end<7 && grid[end][lane]===e) end++
        const width=(end-i)*unit
        if(e) eventCell(row,e,width)
        else row.addSpacer(width)
        i=end
      }
      drawn++
    }
    w.addSpacer(weekH-17.5-drawn*rowH)
  }
  w.addSpacer()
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
