export default function NotFound() {
  return (<main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
    <div><h1 style={{ fontFamily: 'var(--serif)', fontWeight: 500 }}>הקישור לא נמצא</h1><p style={{ color: 'var(--muted)' }}>ייתכן שהקישור הועתק באופן חלקי. בדקו את ההודעה שקיבלתם.</p></div>
  </main>);
}
