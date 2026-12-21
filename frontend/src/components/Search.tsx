import { useState } from 'react'
import { ArrowRight, Mic, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast, useDemo } from '../store'
interface Recognition {
  lang: string
  start: () => void
  onresult: (e: { results: { transcript: string }[][] }) => void
  onerror: () => void
  onend: () => void
}
type VoiceWindow = Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}
export function SearchBar({
  initial = '',
  submit,
}: {
  initial?: string
  submit?: (v: string) => void
}) {
  const [v, set] = useState(initial),
    [listening, listen] = useState(false)
  const language = useDemo((s) => s.student.language)
  const nav = useNavigate()
  function mic() {
    const w = window as VoiceWindow,
      Voice = w.SpeechRecognition ?? w.webkitSpeechRecognition
    const fallback = () => {
      listen(false)
      toast('Voice unavailable. Type a request instead.')
    }
    if (!Voice) return fallback()
    if (
      !confirm(
        'Your browser may process audio online. Use only a sample food request. Start listening?',
      )
    )
      return
    try {
      const speech = new Voice()
      speech.lang = language === 'Hindi' ? 'hi-IN' : language === 'Bengali' ? 'bn-IN' : 'en-IN'
      speech.onresult = (e) => set(e.results[0][0].transcript)
      speech.onend = () => listen(false)
      speech.onerror = fallback
      listen(true)
      speech.start()
    } catch {
      fallback()
    }
  }
  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault()
        if (submit) submit(v)
        else nav('/reverse?q=' + encodeURIComponent(v.trim()))
      }}
    >
      <Search className="searchicon" size={23} />
      <input
        aria-label="Search for food within your budget"
        placeholder={listening ? 'Listening…' : 'Try “Chicken biryani under ₹120”'}
        value={v}
        onChange={(e) => set(e.target.value)}
        maxLength={140}
      />
      <button
        type="button"
        aria-label="Voice search"
        disabled={listening}
        title="Voice input may use your browser’s online speech service"
        onClick={mic}
      >
        <Mic size={21} />
      </button>
      <button className="primary" aria-label="Find food">
        <span>Find food</span>
        <ArrowRight size={19} />
      </button>
    </form>
  )
}
