import { useState, useRef, useCallback, useEffect } from 'react';

interface UseSTTOptions {
  serverUrl: string;
  /** 最终识别结果回调（触发自动发送） */
  onRecognized: (text: string) => void;
  /** 实时识别中间结果回调（更新输入框） */
  onInterimText: (text: string) => void;
}

interface UseSTTReturn {
  listening: boolean;
  toggleSTT: () => Promise<void>;
}

/** 语音识别 hook — Azure Speech SDK 的浏览器端封装 */
export function useSTT({ serverUrl, onRecognized, onInterimText }: UseSTTOptions): UseSTTReturn {
  const [listening, setListening] = useState(false);
  const sttRef = useRef<any>(null);

  const toggleSTT = useCallback(async () => {
    if (listening) {
      sttRef.current?.stopContinuousRecognitionAsync?.();
      setListening(false);
      return;
    }
    try {
      const tokenRes = await fetch(`${serverUrl}/api/stt/token`);
      if (!tokenRes.ok) throw new Error(`token ${tokenRes.status}`);
      const { token, region } = await tokenRes.json();
      const SpeechSDK = (window as any).SpeechSDK;
      if (!SpeechSDK) { alert('Speech SDK not loaded'); return; }
      const cfg = SpeechSDK.SpeechConfig.fromAuthorizationToken(token, region);
      cfg.speechRecognitionLanguage = 'en-US';
      const recognizer = new SpeechSDK.SpeechRecognizer(cfg, SpeechSDK.AudioConfig.fromDefaultMicrophoneInput());
      sttRef.current = recognizer;

      recognizer.recognizing = (_s: any, e: any) => {
        if (e.result.text) onInterimText(e.result.text);
      };
      recognizer.recognized = (_s: any, e: any) => {
        if (e.result.text) onRecognized(e.result.text);
        setListening(false);
        recognizer.close();
        sttRef.current = null;
      };
      recognizer.canceled = () => { setListening(false); sttRef.current = null; };
      recognizer.sessionStopped = () => { setListening(false); sttRef.current = null; };

      await recognizer.startContinuousRecognitionAsync();
      setListening(true);
    } catch (err: any) {
      console.warn('STT failed:', err.message);
      alert('Microphone permission denied or speech recognition failed to start.');
      setListening(false);
    }
  }, [listening, serverUrl, onRecognized, onInterimText]);

  // 组件卸载时关闭 recognizer，防止泄漏
  useEffect(() => {
    return () => {
      if (sttRef.current) {
        try { sttRef.current.close(); } catch {}
        sttRef.current = null;
      }
    };
  }, []);

  return { listening, toggleSTT };
}
