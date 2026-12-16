if(process.type==='renderer'){
  const {contextBridge,ipcRenderer}=require('electron')
  contextBridge.exposeInMainWorld('sona',{request:(action,state)=>ipcRenderer.invoke('studio',action,state)})
}else{
  const {app,BrowserWindow,Menu,Tray,ipcMain,shell,dialog}=require('electron')
  const fs=require('node:fs'), path=require('node:path')
  const settings=path.join(app.getPath('userData'),'apo-path.txt')
  const candidates=[process.env.ProgramW6432,process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean).flatMap(dir=>['EqualizerAPO','Equalizer APO'].map(name=>path.join(dir,name)))
  function validRoot(dir){
    return dir && path.isAbsolute(dir) && fs.existsSync(path.join(dir,'config','config.txt')) &&
      ['Editor.exe','DeviceSelector.exe','Configurator.exe'].some(name=>fs.existsSync(path.join(dir,name)))
  }
  let root
  try{root=fs.readFileSync(settings,'utf8').trim()}catch{}
  if(!validRoot(root))root=candidates.find(validRoot)
  const marker='# Sona Studio v1'
  const hook='\r\n'+marker+'\r\nDevice: all\r\nStage: post-mix\r\nInclude: SonaStudio.txt\r\n'
  function profile(s){
    const lines=[marker]
    if(!s.on)return marker+'\r\n# Bypassed\r\n'
    const [bass,clarity,space,boost]=s.fx
    const bands=s.eq?s.bands:Array(10).fill(0)
    const width=space/500
    const gain=boost*.06-Math.max(0,...bands)-Math.max(bass,clarity)*.06-20*Math.log10(1+2*width)
    lines.push('Channel: all','Preamp: '+gain.toFixed(2)+' dB')
    function filter(type,hz,db,q){
      if(db)lines.push('Filter: ON '+type+' Fc '+hz+' Hz Gain '+db.toFixed(2)+' dB'+(q?' Q '+q:''))
    }
    filter('LS',105,bass*.06)
    filter('PK',3200,clarity*.06,0.85)
    ;[32,64,125,250,500,1000,2000,4000,8000,16000].forEach((f,i)=>filter('PK',f,bands[i],1.41))
    if(space)lines.push('Copy: L='+(1+width).toFixed(3)+'*L+-'+width.toFixed(3)+'*R R='+(1+width).toFixed(3)+'*R+-'+width.toFixed(3)+'*L')
    return lines.join('\r\n')+'\r\n'
  }
  async function request(action,s){
    if(action==='outputs')return shell.openExternal('ms-settings:sound')
    if(action==='locate'||(!validRoot(root)&&['connect','devices'].includes(action))){
      const selection=await dialog.showOpenDialog(BrowserWindow.getAllWindows()[0],{
        title:'Choose the Equalizer APO installation folder containing Editor.exe',
        defaultPath:process.env.ProgramFiles,properties:['openDirectory']
      })
      if(selection.canceled)return 'Folder selection cancelled. No changes made.'
      let dir=selection.filePaths[0]
      if(path.basename(dir).toLowerCase()==='config')dir=path.dirname(dir)
      if(!validRoot(dir))return 'Cannot find the APO editor or config/config.txt. Choose the EqualizerAPO folder.'
      fs.mkdirSync(path.dirname(settings),{recursive:true})
      fs.writeFileSync(settings,dir)
      root=dir
      if(action==='locate')return 'Found '+dir+' · Click Connect.'
    }
    if(!validRoot(root))return 'Equalizer APO not found. Click Connect to select its folder.'
    const config=path.join(root,'config','config.txt')
    const file=path.join(root,'config','SonaStudio.txt')
    if(action==='devices'){
      for(const name of ['DeviceSelector.exe','Configurator.exe']){
        const exe=path.join(root,name)
        if(fs.existsSync(exe))return (await shell.openPath(exe))||'Choose your outputs in the Equalizer APO window.'
      }
      return 'Open Equalizer APO Device Selector from the Windows Start menu.'
    }
    const original=fs.readFileSync(config,'utf8')
    const linked=original.includes(hook)
    if(action==='status')return linked?'Profile linked · Check playback devices':'Select playback devices, then click Connect.'
    if(action==='disconnect'){
      if(linked)fs.writeFileSync(config,original.replace(hook,''))
      return 'Disconnected'
    }
    if(!['apply','connect'].includes(action))return
    if(!linked && action!=='connect')return 'Click Connect to apply changes.'
    if(!linked && (/SonaStudio\.txt/i.test(original)||original.includes('\uFFFD')||original.includes('\0')))return 'Review config.txt before connecting.'
    if(fs.existsSync(file)&&!fs.readFileSync(file,'utf8').startsWith(marker))return 'SonaStudio.txt is already in use.'
    function valid(a,n,min,max){return Array.isArray(a)&&a.length===n&&a.every(v=>Number.isFinite(v)&&v>=min&&v<=max)}
    if(!valid(s.fx,4,0,100)||!valid(s.bands,10,-12,12))return 'Invalid settings'
    if(!linked)fs.copyFileSync(config,config+'.before-sona-'+Date.now(),fs.constants.COPYFILE_EXCL)
    fs.writeFileSync(file,profile(s))
    if(!linked)fs.appendFileSync(config,hook)
    return s.on?'Connected · Profile saved to '+file:'Connected · Sona bypassed'
  }
  let tray,win,quitting=false
  function restore(){
    if(!win || win.isDestroyed())return
    if(win.isMinimized())win.restore()
    win.show()
    win.focus()
  }
  app.on('second-instance',restore)
  app.on('before-quit',()=>{quitting=true})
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
      try{return await request(a,s)}catch(err){return 'Equalizer APO · '+(err.code||'Error')+' · '+(err.path||'Check folder permissions')}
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
