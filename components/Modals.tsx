'use client';
export function Disclaimer({ onAccept }: { onAccept: () => void }) {
  return (
    <div className="modal">
      <div className="modal-card">
        <h2>Before we learn</h2>
        <div className="disclaimer-box">
          <p><b>This app is not rabbinically approved.</b></p>
          <p><b>AI makes mistakes.</b> Do not rely on it for the correct understanding of the Gemara, the meforshim or any other material, and never for halachic rulings. For any practical question, ask your rav.</p>
          <p><b>It is never meant to take the place of a real chavrusa</b>, a rebbi, or learning in the beis medrash. It is a tool to help you learn, not a replacement for learning with people.</p>
        </div>
        <p className="muted" style={{ fontSize: 14 }}>It reads the real text from Sefaria and shows you its sources, so you can always check them inside.</p>
        <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>Colors, fonts and sizes are in Settings.</p>
        <button className="btn primary" style={{ width: '100%', marginTop: 8 }} onClick={onAccept}>I understand</button>
      </div>
    </div>
  );
}

export function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2>What can I ask for?</h2>
        <p>Just talk to your chavrusa. For example:</p>
        <ul>
          <li><b>Start:</b> “Let’s learn today’s daf,” “Teach me about bishul on Shabbos,” “Pick a topic for me.”</li>
          <li><b>Move:</b> “Next” (just reads the next line, free), “Continue” (next piece with explanation and a question, uses AI), “Go back,” “Read it again,” “Open the Taz.”</li>
          <li><b>Depth:</b> “Go deeper,” “Simpler please,” “Let’s speed up.”</li>
          <li><b>Style:</b> “Push me harder,” “Be gentler,” “Quiz me,” “Give me the Chassidic angle,” “You explain first.”</li>
          <li><b>Memory:</b> “Don’t translate Rashi for me,” “What do you remember about me?,” “Forget that.”</li>
          <li><b>Wrap up:</b> “Let’s stop here,” “Save this as a note.”</li>
        </ul>
        <p className="muted" style={{ fontSize: 14 }}>You can also change style, depth, and model in Settings at any time. The full rules it follows: <a href="/guide">How we learn</a>.</p>
        <button className="btn primary" style={{ width: '100%' }} onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}
