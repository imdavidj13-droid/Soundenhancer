if(process.type==='renderer'){
  const {contextBridge,ipcRenderer}=require('electron')
  contextBridge.exposeInMainWorld('sona',{listen:fn=>ipcRenderer.on('audio',(_,key,value)=>fn(key,value)),request:(action,state)=>ipcRenderer.invoke('studio',action,state)})
}else{
  const {app,BrowserWindow,Menu,Tray,ipcMain,shell,dialog}=require('electron')
  const path=require('node:path')
  const {spawn,execFile}=require('node:child_process')
  const {createInterface}=require('node:readline')
  const engine=path.join(process.resourcesPath,'SonaEngine.exe')
  let retry, failures=0
  function retryStart(){
    clearTimeout(retry)
    if(!quitting&&lastState?.on&&failures++<6)
      retry=setTimeout(()=>start().catch(()=>notify('status','Audio startup failed. Check Windows Sound.')),3000)
  }
  let child=null,busy=false,lastState,closing=false
  function notify(kind,data){
    if(win&&!win.isDestroyed())win.webContents.send('audio',kind,data)
  }
  function runTool(name,args){
    return new Promise(resolve=>execFile(name,args,{windowsHide:true},err=>resolve(err?err.code:0)))
  }
  function writeState(){
    if(!child||!child.stdin.writable||closing)return
    const s=lastState
    child.stdin.write([+s.on,+s.eq,...s.fx,...s.bands].join(' ')+'\n')
  }
  function shutdown(){
    if(!child||closing)return
    closing=true
    child.stdin.end('quit\n')
  }
  async function start(){
    if(child||busy||quitting||!lastState?.on)return
    busy=true
    clearTimeout(retry)
    try{
      const code=await runTool(engine,['--probe'])
      if(quitting||child||!lastState.on)return
      if(code){
        notify('status',code===3?'Playback device unavailable. Enable FxSound Audio Enhancer in Windows Sound or rerun SonaSetup.exe.':'Audio startup failed ('+code+'). Check Windows Sound.')
        retryStart()
        return
      }
      notify('status','Starting playback…')
      const p=spawn(engine,[],{windowsHide:true,stdio:['pipe','pipe','ignore']})
      child=p;closing=false
      p.stdin.on('error',()=>{})
      p.on('error',()=>notify('status','Could not launch SonaEngine.exe. Reinstall Sona.'))
      createInterface({input:p.stdout}).on('line',line=>{
        if(p!==child||closing)return
        if(line.startsWith('devices'))notify('devices',line.split('\t').slice(1))
        if(line.startsWith('applied ')){
          notify('connected',true)
        }
        if(line.startsWith('audio ')){failures=0;notify('meter',line.split(' ').slice(1))}
      })
      p.once('close',exit=>{
        child=null
        notify('connected',false)
        notify('devices',[])
        const planned=closing
        closing=false
        if(quitting)return app.quit()
        if(!lastState.on)return notify('status','Enhancement off · Windows playback restored')
        if(planned)start()
        else{
          notify('status','Audio engine stopped ('+exit+'). Close FxSound and check Windows Sound.')
          retryStart()
        }
      })
      writeState()
    }finally{busy=false}
  }
  async function request(a,s){
    if(a==='hide'){if(tray)win.hide();else win.minimize();return}
    if(a==='outputs')return shell.openExternal('ms-settings:sound')
    if(a==='source')return shell.openExternal('https://github.com/imdavidj13-droid/Soundenhancer')
    if(a==='output'){
      if(child&&!closing&&typeof s==='string'&&/^[a-zA-Z0-9.{}-]{1,160}$/.test(s))child.stdin.write('output '+s+'\n')
      return
    }
    if(!s||!Array.isArray(s.fx)||s.fx.length!==5||!Array.isArray(s.bands)||s.bands.length!==10||
      ![...s.fx,...s.bands].every(Number.isFinite))return 'Invalid audio profile'
    if(a!=='status'&&a!=='apply')return
    if(!lastState||s.on!==lastState.on)failures=0
    lastState=s
    if(!s.on){
      clearTimeout(retry)
      shutdown()
      return child?'Restoring Windows playback…':'Enhancement off'
    }
    if(child)writeState()
    else return start()
  }
  let tray,win,quitting=false
  function restore(){
    if(!win || win.isDestroyed())return
    if(win.isMinimized())win.restore()
    win.show()
    win.focus()
  }
  app.on('second-instance',restore)
  app.on('before-quit',e=>{
    quitting=true
    if(child){
      e.preventDefault()
      shutdown()
      setTimeout(()=>{if(child)child.kill()},6000).unref()
    }
  })
  app.on('will-quit',()=>tray?.destroy())
  if(!app.requestSingleInstanceLock())app.quit()
  else app.whenReady().then(()=>{
    Menu.setApplicationMenu(null)
    app.setAppUserModelId('studio.sona.player')
    const icon=path.join(__dirname,'icon.png')
    const area=require("electron").screen.getPrimaryDisplay().workAreaSize
    const scale=Math.min(1,area.width/1040,area.height/588)
    win=new BrowserWindow({icon,show:!process.argv.includes('--tray'),frame:false,resizable:false,maximizable:false,fullscreenable:false,width:Math.ceil(1040*scale),height:Math.ceil(588*scale),backgroundColor:'#0d1120',webPreferences:{zoomFactor:scale,preload:__filename,sandbox:true,contextIsolation:true,nodeIntegration:false}})
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    win.webContents.on('will-navigate',event=>event.preventDefault())
    ipcMain.handle('studio',async(e,a,s)=>{
      if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)return
      try{return await request(a,s)}catch(err){return 'Sona · '+(err.code||'Connection error')}
    })
    win.on('query-session-end',()=>{quitting=true})
    win.on('session-end',()=>{quitting=true})
    try{
      tray=new Tray(icon)
      tray.setToolTip('Sona · Sound Studio')
      tray.on('click',restore)
      tray.on('double-click',restore)
      const startup=()=>app.getLoginItemSettings({path:process.execPath}).openAtLogin
      tray.setContextMenu(Menu.buildFromTemplate([
        {label:'Open Sona',click:restore},
        {label:'Start with Windows',type:'checkbox',checked:startup(),click:item=>{
          app.setLoginItemSettings({openAtLogin:item.checked,path:process.execPath,args:['--tray']})
        }},
        {type:'separator'},
        {label:'Quit Sona',click:()=>{quitting=true;app.quit()}}
      ]))
      win.on('close',e=>{if(!quitting){e.preventDefault();win.hide()}})
      win.on('minimize',()=>{if(!quitting)win.hide()})
      if(process.argv.includes('--tray'))win.hide()
    }catch(error){
      tray?.destroy()
      tray=null
      win.show()
      dialog.showErrorBox('Sona','Tray unavailable. Closing the window will exit Sona.')
    }
    win.loadFile('index.html')
  })
  app.on('window-all-closed',()=>app.quit())
}
