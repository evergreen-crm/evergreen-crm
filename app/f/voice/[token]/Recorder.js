'use client';
// Voice note: record up to 90 seconds in the browser; the recording goes into the form as a hidden field.
import { useRef, useState } from 'react';

const MAX_SEC = 90;

export default function Recorder() {
  const [state, setState] = useState('idle'); // idle | rec | done | error
  const [sec, setSec] = useState(0);
  const [url, setUrl] = useState(null);
  const [data, setData] = useState('');
  const rec = useRef(null);
  const timer = useRef(null);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
      const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
      const chunks = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(timer.current);
        const blob = new Blob(chunks, { type: r.mimeType || 'audio/webm' });
        setUrl(URL.createObjectURL(blob));
        const fr = new FileReader();
        fr.onload = () => { setData(String(fr.result)); setState('done'); };
        fr.readAsDataURL(blob);
      };
      rec.current = r;
      r.start();
      setSec(0); setState('rec');
      timer.current = setInterval(() => setSec((s) => { if (s + 1 >= MAX_SEC) r.state === 'recording' && r.stop(); return s + 1; }), 1000);
    } catch { setState('error'); }
  }
  const stop = () => rec.current?.state === 'recording' && rec.current.stop();
  const clear = () => { setData(''); setUrl(null); setState('idle'); };

  return (
    <div className="mv-rec">
      <input type="hidden" name="audio" value={data} />
      {state === 'idle' && <button type="button" className="secondary" onClick={start}>🎤 Record a voice note</button>}
      {state === 'rec' && <button type="button" onClick={stop}>⏹ Stop ({MAX_SEC - sec}s left)</button>}
      {state === 'done' && <span><audio controls src={url} /> <button type="button" className="secondary" onClick={clear}>Delete and record again</button></span>}
      {state === 'error' && <p className="small">Your device didn’t let us use the microphone. You can type instead.</p>}
    </div>
  );
}
