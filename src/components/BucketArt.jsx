// Decorative CSS-drawn Christmas bucket with paper slips peeking out.
export default function BucketArt({ size = 280, slips = 6 }) {
  return (
    <div className="bucket-art" style={{ '--size': `${size}px` }} aria-hidden>
      <div className="ba-slips">
        {Array.from({ length: slips }).map((_, i) => (
          <span key={i} style={{ '--i': i, '--n': slips }} />
        ))}
      </div>
      <div className="big-bucket">
        <div className="bucket-rim" />
        <div className="bucket-body">
          <div className="bucket-band" />
          <div className="bucket-star">★</div>
        </div>
      </div>
      <div className="bucket-shadow" />
    </div>
  )
}
