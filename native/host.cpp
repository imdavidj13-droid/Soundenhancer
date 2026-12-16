// Development transport. Supply a dedicated silent virtual render endpoint and
// a different physical endpoint. Never capture the Windows default implicitly.
#define NOMINMAX
#include <windows.h>
#include <cstring>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <wrl/client.h>
#include <iostream>
#include <vector>
#include <string>
#include "processor.hpp"
using Microsoft::WRL::ComPtr;
void check(HRESULT hr) { if(FAILED(hr))throw hr; }
volatile LONG stopping=0;
BOOL WINAPI stop(DWORD ev){
    if(ev!=CTRL_C_EVENT && ev!=CTRL_BREAK_EVENT)return FALSE;
    InterlockedExchange(&stopping,1);return TRUE;
}
struct Stream {
    ComPtr<IMMDevice> device;
    ComPtr<IAudioClient> client;
    std::wstring id;
    Stream(IMMDeviceEnumerator* e,const wchar_t* name){
        check(e->GetDevice(name,&device));
        ComPtr<IMMEndpoint> endpoint;
        check(device.As(&endpoint));
        EDataFlow flow;check(endpoint->GetDataFlow(&flow));
        if(flow!=eRender)throw E_INVALIDARG;
        LPWSTR p=nullptr;check(device->GetId(&p));id=p;CoTaskMemFree(p);
        check(device->Activate(__uuidof(IAudioClient),CLSCTX_ALL,nullptr,(void**)client.GetAddressOf()));
    }
};
int run(int argc,wchar_t** argv){
    ComPtr<IMMDeviceEnumerator> devices;
    check(CoCreateInstance(__uuidof(MMDeviceEnumerator),nullptr,CLSCTX_ALL,IID_PPV_ARGS(&devices)));
    if(argc==1){
        ComPtr<IMMDeviceCollection> list;
        check(devices->EnumAudioEndpoints(eRender,DEVICE_STATE_ACTIVE,&list));
        UINT count;check(list->GetCount(&count));
        for(UINT i=0;i<count;i++){
            ComPtr<IMMDevice> d;check(list->Item(i,&d));
            LPWSTR id=nullptr;check(d->GetId(&id));std::wcout<<id<<L'\n';CoTaskMemFree(id);
        }
        return 0;
    }
    if(argc!=4 || std::wstring(argv[1])!=L"--virtual-source")throw E_INVALIDARG;
    Stream src(devices.Get(),argv[2]),dst(devices.Get(),argv[3]);
    if(_wcsicmp(src.id.c_str(),dst.id.c_str())==0)throw E_INVALIDARG;
    WAVEFORMATEX* mix=nullptr;
    check(src.client->GetMixFormat(&mix));
    const auto rate=mix->nSamplesPerSec;
    const bool stereo=mix->nChannels==2;
    CoTaskMemFree(mix);
    if(!stereo)throw AUDCLNT_E_UNSUPPORTED_FORMAT;
    WAVEFORMATEX fmt={WAVE_FORMAT_IEEE_FLOAT,2,rate,rate*8,8,32,0};
    const DWORD conversion=AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM|AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY;
    check(src.client->Initialize(AUDCLNT_SHAREMODE_SHARED,AUDCLNT_STREAMFLAGS_LOOPBACK|conversion,600000,0,&fmt,nullptr));
    check(dst.client->Initialize(AUDCLNT_SHAREMODE_SHARED,conversion,600000,0,&fmt,nullptr));
    ComPtr<IAudioCaptureClient> input;ComPtr<IAudioRenderClient> output;
    check(src.client->GetService(IID_PPV_ARGS(&input)));
    check(dst.client->GetService(IID_PPV_ARGS(&output)));
    UINT32 capacity;check(dst.client->GetBufferSize(&capacity));
    sona::Profile profile;
    profile.bass=38;profile.clarity=22;profile.space=28;
    profile.bands={3,3,1,0,-1,0,1,1,2,2};
    sona::Processor dsp(rate,profile);
    std::vector<float> audio(capacity*2);
    SetConsoleCtrlHandler(stop,TRUE);
    check(src.client->Start());
    bool started=false;
    while(!InterlockedCompareExchange(&stopping,0,0)){
        UINT32 frames=0;
        check(input->GetNextPacketSize(&frames));
        if(!frames){Sleep(2);continue;}
        if(frames>capacity)throw AUDCLNT_E_BUFFER_TOO_LARGE;
        BYTE* data=nullptr;DWORD flags;
        check(input->GetBuffer(&data,&frames,&flags,nullptr,nullptr));
        if(flags&AUDCLNT_BUFFERFLAGS_SILENT)std::fill_n(audio.data(),frames*2,0.f);
        else std::memcpy(audio.data(),data,frames*8);
        check(input->ReleaseBuffer(frames));
        dsp.process(audio.data(),frames);
        UINT32 used;
        check(dst.client->GetCurrentPadding(&used));
        if(used+frames>capacity)continue;
        BYTE* out=nullptr;check(output->GetBuffer(frames,&out));
        std::memcpy(out,audio.data(),frames*8);
        check(output->ReleaseBuffer(frames,0));
        if(!started){check(dst.client->Start());started=true;}
    }
    src.client->Stop();dst.client->Stop();return 0;
}
int wmain(int argc,wchar_t** argv){
    const HRESULT hr=CoInitializeEx(nullptr,COINIT_MULTITHREADED);
    if(FAILED(hr))return 1;
    int code=1;
    try{code=run(argc,argv);}
    catch(HRESULT failure){std::cerr<<"WASAPI error 0x"<<std::hex<<failure<<'\n';}
    catch(const std::exception& error){std::cerr<<error.what()<<'\n';}
    CoUninitialize();return code;
}
