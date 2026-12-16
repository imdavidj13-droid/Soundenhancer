if(process.type==='renderer'){
  const {contextBridge,ipcRenderer}=require('electron')
  contextBridge.exposeInMainWorld('sona',{request:(action,state)=>ipcRenderer.invoke('studio',action,state)})
}else{
  const {app,BrowserWindow,Menu,ipcMain,shell,dialog}=require('electron')
  const fs=require('node:fs'), path=require('node:path')
  const root=path.join(process.env.ProgramFiles,'EqualizerAPO')
  const config=path.join(root,'config','config.txt')
  const file=path.join(root,'config','SonaStudio.txt')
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
  function request(action,s){
    if(action==='download')return shell.openExternal('https://sourceforge.net/projects/equalizerapo/')
    if(action==='outputs')return shell.openExternal('ms-settings:sound')
    if(action==='devices'){
      for(const name of ['DeviceSelector.exe','Configurator.exe']){
        const exe=path.join(root,name)
        if(fs.existsSync(exe))return shell.openPath(exe)
      }
      return shell.openExternal('https://sourceforge.net/projects/equalizerapo/')
    }
    if(!fs.existsSync(config))return 'Install Equalizer APO in its default folder first.'
    const original=fs.readFileSync(config,'utf8')
    const linked=original.includes(hook)
    if(action==='status')return linked?'Profile linked · Check playback devices':'Select playback devices, then click Connect.'
    if(action==='disconnect'){
      if(linked)fs.writeFileSync(config,original.replace(hook,''))
      return 'Disconnected'
    }
    if(!linked && action!=='connect')return 'Click Connect to apply changes.'
    if(!linked && (/SonaStudio\.txt/i.test(original)||original.includes('\uFFFD')||original.includes('\0')))return 'Review config.txt before connecting.'
    if(fs.existsSync(file)&&!fs.readFileSync(file,'utf8').startsWith(marker))return 'SonaStudio.txt is already in use.'
    function valid(a,n,min,max){return Array.isArray(a)&&a.length===n&&a.every(v=>Number.isFinite(v)&&v>=min&&v<=max)}
    if(!valid(s.fx,4,0,100)||!valid(s.bands,10,-12,12))return 'Invalid settings'
    if(!linked)fs.copyFileSync(config,config+'.before-sona-'+Date.now(),fs.constants.COPYFILE_EXCL)
    fs.writeFileSync(file,profile(s))
    if(!linked)fs.appendFileSync(config,hook)
    return s.on?'Profile saved · Check playback devices':'Sona bypassed'
  }
  if(!app.requestSingleInstanceLock())app.quit()
  else app.whenReady().then(()=>{
    Menu.setApplicationMenu(null)
    const win=new BrowserWindow({width:1260,height:840,minWidth:930,minHeight:640,backgroundColor:'#0d1120',webPreferences:{preload:__filename,sandbox:true,contextIsolation:true,nodeIntegration:false}})
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    win.webContents.on('will-navigate',event=>event.preventDefault())
    ipcMain.handle('studio',async(e,a,s)=>{
      if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)return
      try{return await request(a,s)}catch(err){return 'Could not update Equalizer APO · '+(err.code||'Check access')}
    })
    win.loadFile('index.html')
  })
  app.on('window-all-closed',()=>app.quit())
}
