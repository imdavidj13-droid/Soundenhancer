if(process.type==='renderer'){
  const {contextBridge,ipcRenderer}=require('electron')
  contextBridge.exposeInMainWorld('sona',{listen:fn=>ipcRenderer.on('audio',(_,key,value)=>fn(key,value)),request:(action,state)=>ipcRenderer.invoke('studio',action,state)})
}else{
  const {app,BrowserWindow,Menu,Tray,ipcMain,shell,dialog}=require('electron')
  const fs=require('node:fs'), path=require('node:path')
  const {spawn,execFile}=require('node:child_process')
  const {createInterface}=require('node:readline')
  const engine=path.join(process.resourcesPath,'SonaEngine.exe')
  const enabledFile=path.join(app.getPath('userData'),'audio-enabled')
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
  async function start(interactive){
    if(child||busy)return
    busy=true
    try{
      let code=await runTool(engine,['--probe'])
      if(code===3){
        if(!interactive)return 'Click Connect to set up the audio device.'
        const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Install device','Cancel'],cancelId:1,defaultId:1,
          message:'Install the FxSound Audio Enhancer playback device?',
          detail:'Sona will download the Microsoft-signed x64 driver from FxSound’s GitHub repository and check the files before installation. Windows will ask for administrator permission. Sona uses this device to route playback. Close FxSound first. The driver remains installed when Sona is removed.'})
        if(answer.response!==0)return 'Setup cancelled.'
        notify('status','Installing playback device…')
        code=await runTool(path.join(process.resourcesPath,'SonaDevice.exe'),[])
        if(code===3010)return 'Restart Windows, then click Connect.'
        if(code===1223)return 'Windows permission cancelled.'
        if(code===183)return 'Enable FxSound Audio Enhancer in Windows Sound, then reconnect.'
        if(code)return 'Device installation failed ('+code+'). Check internet and Windows permissions.'
        for(let i=0;i<12;i++){
          await new Promise(resolve=>setTimeout(resolve,1000))
          code=await runTool(engine,['--probe'])
          if(!code)break
        }
      }
      if(code)return 'Playback device unavailable ('+code+'). Restart Windows or check Sound settings.'
      if(quitting||child)return
      const p=spawn(engine,[],{windowsHide:true,stdio:['pipe','pipe','ignore']})
      child=p;closing=false
      p.stdin.on('error',()=>{})
      p.on('error',()=>notify('status','Could not launch SonaEngine.exe. Reinstall Sona.'))
      createInterface({input:p.stdout}).on('line',line=>{
        if(p!==child||closing)return
        if(line.startsWith('devices'))notify('devices',line.split('\t').slice(1))
        if(line.startsWith('applied ')){
          try{fs.writeFileSync(enabledFile,'1')}catch{}
          notify('connected',true)
        }
        if(line.startsWith('audio '))notify('meter',line.split(' ').slice(1))
      })
      p.once('close',exit=>{
        child=null
        notify('connected',false)
        notify('devices',[])
        notify('status',closing?'Disconnected':'Audio engine stopped ('+exit+'). Close FxSound and reconnect.')
        closing=false
        if(quitting)app.quit()
      })
      writeState()
    }finally{busy=false}
  }
  async function request(a,s){
    if(a==='outputs')return shell.openExternal('ms-settings:sound')
    if(a==='source')return shell.openExternal('https://github.com/imdavidj13-droid/Soundenhancer')
    if(a==='disconnect'){
      fs.rmSync(enabledFile,{force:true})
      shutdown()
      return child?'Restoring playback…':'Disconnected'
    }
    if(a==='output'){
      if(child&&!closing&&typeof s==='string'&&/^[a-zA-Z0-9.{}-]{1,160}$/.test(s))child.stdin.write('output '+s+'\n')
      return
    }
    if(!s||!Array.isArray(s.fx)||s.fx.length!==4||!Array.isArray(s.bands)||s.bands.length!==10||
      ![...s.fx,...s.bands].every(Number.isFinite))return 'Invalid audio profile'
    lastState=s
    if(a==='status'&&!fs.existsSync(enabledFile))return 'Click Connect to route Windows audio through Sona.'
    if(a==='connect'||a==='status')return start(a==='connect')
    if(a==='apply')writeState()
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
    win=new BrowserWindow({icon,show:!process.argv.includes('--tray'),width:1260,height:840,minWidth:930,minHeight:640,backgroundColor:'#0d1120',webPreferences:{preload:__filename,sandbox:true,contextIsolation:true,nodeIntegration:false}})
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
