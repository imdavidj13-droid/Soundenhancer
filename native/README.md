# Windows audio engine development

This target is separate from the installed controller. It does not install a driver, change Windows defaults or write recordings.

Build in an x64 Visual Studio developer prompt with the Windows SDK using `cl /std:c++17 /EHsc /O2 host.cpp ole32.lib /Fe:SonaEngine.exe`. With no arguments the console host lists active render IDs. For development only, invoke `SonaEngine.exe --virtual-source "<silent virtual render ID>" "<physical output ID>"` with two distinct devices and route the source app to the virtual endpoint. Ctrl+C stops the stream. Use a dedicated stereo virtual endpoint without physical monitoring or a return route from the destination. The host validates different endpoint IDs but cannot identify indirect feedback loops.

The development host runs the Music profile on interleaved stereo float PCM. It drops packets when the destination buffer is full. Production work still includes clock synchronisation, recovery after unplugging hardware, controlled profile updates, driver packaging, signing, and automatic routing and restoration. No physical device is automatically selected. The separate controller still uses APO.
