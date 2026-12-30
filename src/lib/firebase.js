import { initializeApp } from 'firebase/app'
import {
  getAuth, signInAnonymously, signInWithEmailAndPassword, signOut,
} from 'firebase/auth'
import {
  getFirestore, doc, getDoc, getDocs, onSnapshot, collection, runTransaction,
  writeBatch, updateDoc, deleteDoc, setDoc, serverTimestamp,
} from 'firebase/firestore'
import { sha256 } from './sha256.js'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const configured = Boolean(config.apiKey && config.projectId)
const app = configured ? initializeApp(config) : null
const auth = app ? getAuth(app) : null
const db = app ? getFirestore(app) : null

/* ---------------- helpers ---------------- */
const lower = (s) => s.trim().toLowerCase()
const bucketRef = (code) => doc(db, 'buckets', code)
const secretFor = (code, password) => sha256(`xff:${code}:${password}`)
/** Document id of the sealed slip that holds `name`'s secret friend. */
const slipKey = (code, name) => sha256(`xff-slip:${code}:${lower(name)}`)
const sub = (code, name) => collection(db, 'buckets', code, name)

/** Commit many writes in batches of 400 (Firestore allows 500). `last` goes in the final batch. */
async function commitChunks(ops, last = []) {
  const chunks = []
  for (let i = 0; i < ops.length; i += 400) chunks.push(ops.slice(i, i + 400))
  if (!chunks.length || chunks[chunks.length - 1].length + last.length > 450) chunks.push([])
  chunks[chunks.length - 1].push(...last)
  for (const chunk of chunks) {
    const batch = writeBatch(db)
    chunk.forEach((op) => op(batch))
    await batch.commit()
  }
}

function shuffle(list) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Randomly pair every shaker with a friend from `friends`, never themselves,
 * and never two people who got each other (A -> B and B -> A).
 * `fixed` holds pairs that are already decided (lowercase shaker -> friend).
 * A swap is only unavoidable with 2 people, or when already-decided pairs force
 * it: then the pairing with the fewest swaps is used.
 */
function derange(shakers, friends, fixed = new Map()) {
  if (shakers.length !== friends.length) throw new Error('Names and slips do not match. Please reset the draw.')
  if (!shakers.length) return []
  let best = null
  let bestSwaps = Infinity
  for (let attempt = 0; attempt < 5000; attempt++) {
    const f = shuffle(friends)
    if (!shakers.every((s, i) => lower(s) !== lower(f[i]))) continue
    const gives = new Map()
    fixed.forEach((friend, shaker) => gives.set(lower(shaker), lower(friend)))
    shakers.forEach((s, i) => gives.set(lower(s), lower(f[i])))
    let swaps = 0
    gives.forEach((friend, shaker) => {
      if (shaker < friend && gives.get(friend) === shaker) swaps++
    })
    if (swaps < bestSwaps) {
      best = shakers.map((s, i) => [s, f[i]])
      bestSwaps = swaps
      if (!swaps) break
    }
  }
  if (!best) throw new Error('Could not pair the remaining names. Please reset the draw.')
  return best
}

function friendly(err) {
  const c = err?.code || ''
  if (c.includes('permission-denied')) return new Error('Permission denied')
  if (c.includes('unavailable')) return new Error('You seem to be offline. Please try again.')
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found'))
    return new Error('Wrong email or password')
  if (c.includes('configuration-not-found'))
    return new Error('Firebase Authentication is not set up. In the Firebase console open Authentication, click "Get started" and enable the Anonymous and Email/Password sign-in methods.')
  if (c.includes('admin-restricted-operation') || c.includes('operation-not-allowed'))
    return new Error('This sign-in method is disabled. Enable Anonymous and Email/Password in Firebase Authentication → Sign-in method.')
  return err instanceof Error ? err : new Error(String(err))
}

function randomCode() {
  const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I to avoid confusion
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => alpha[b % alpha.length]).join('')
}

function randomIndex(n) {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return Math.floor((a[0] / 2 ** 32) * n)
}

export function normalizeCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}

/** Every visitor gets a silent anonymous account (needed by the security rules). */
export async function ensureUser() {
  if (!configured) throw new Error('Firebase is not configured')
  await auth.authStateReady()
  if (auth.currentUser) return auth.currentUser
  try {
    return (await signInAnonymously(auth)).user
  } catch (e) {
    throw friendly(e)
  }
}

/* ---------------- device memory ---------------- */
const MY_BUCKETS = 'xff-my-buckets'
const read = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d }
}
export const myBuckets = () => read(MY_BUCKETS, [])
export function rememberBucket(code, title) {
  const list = myBuckets().filter((b) => b.code !== code)
  localStorage.setItem(MY_BUCKETS, JSON.stringify([{ code, title }, ...list].slice(0, 20)))
}
export function forgetBucket(code) {
  localStorage.setItem(MY_BUCKETS, JSON.stringify(myBuckets().filter((b) => b.code !== code)))
}

/* ---------------- public ---------------- */
export async function createBucket(title, password) {
  const user = await ensureUser()
  title = title.trim()
  if (!title) throw new Error('Please give your bucket a name')
  if (password.length < 4) throw new Error('Password must be at least 4 characters')

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode()
    if ((await getDoc(bucketRef(code))).exists()) continue
    const secret = secretFor(code, password)
    const batch = writeBatch(db)
    batch.set(bucketRef(code), {
      title,
      tagline: 'Shake the bucket, find your secret Christmas friend, and spread some festive joy!',
      eventDate: '',
      budget: '',
      note: '',
      members: [],
      drawnShakers: [],
      takenFriends: [], // legacy, no longer used
      sealed: false,
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
    })
    batch.set(doc(db, 'buckets', code, 'secrets', secret), { at: serverTimestamp() })
    batch.set(doc(db, 'buckets', code, 'owners', user.uid), { secret, at: serverTimestamp() })
    try {
      await batch.commit()
    } catch (e) {
      throw friendly(e)
    }
    rememberBucket(code, title)
    return code
  }
  throw new Error('Could not create a bucket, please try again')
}

/** Live bucket updates. Returns an unsubscribe function. */
export function watchBucket(code, onData, onError) {
  if (!configured) {
    onError(new Error('Firebase is not configured'))
    return () => {}
  }
  return onSnapshot(
    bucketRef(code),
    (snap) => (snap.exists() ? onData({ code, ...snap.data() }) : onError(new Error('Bucket not found'))),
    (e) => onError(friendly(e))
  )
}

/**
 * How secrecy works:
 *  - The organizer's device pre-draws everyone (sealBucket) and stores each
 *    pair in buckets/{code}/slips/{key}. Slips are readable only by the
 *    organizer, and by the one device that claimed that name.
 *  - A participant "draws" by claiming their name: claims/{key} binds the slip
 *    to their device, drawers/{uid} records that this device has drawn
 *    (one draw per device), and their name is added to drawnShakers.
 *  - The public bucket only shows WHO has drawn, never which friends are taken.
 */
export async function drawFriend(code, shaker) {
  const user = await ensureUser()
  const key = slipKey(code, shaker)
  const drawerRef = doc(db, 'buckets', code, 'drawers', user.uid)
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(bucketRef(code))
      if (!snap.exists()) throw new Error('Bucket not found')
      const b = snap.data()
      if (!b.sealed) throw new Error('The organizer hasn’t opened the draw yet')
      if (!b.members.includes(shaker)) throw new Error('Name is not in this bucket')
      if (b.drawnShakers.some((d) => lower(d) === lower(shaker)))
        throw new Error(`${shaker} has already found a friend`)
      if ((await tx.get(drawerRef)).exists())
        throw new Error('You have already drawn your friend.')

      tx.set(doc(db, 'buckets', code, 'claims', key), { uid: user.uid, at: serverTimestamp() })
      tx.set(drawerRef, { key, shaker, at: serverTimestamp() })
      tx.update(bucketRef(code), { drawnShakers: [...b.drawnShakers, shaker] })
    })
    const slip = await getDoc(doc(db, 'buckets', code, 'slips', key))
    return { shaker, friend: slip.data().friend }
  } catch (e) {
    throw friendly(e)
  }
}

/** The friend this device drew in this bucket, or null. */
export async function myDraw(code) {
  if (!configured) return null
  const user = await ensureUser()
  try {
    const d = await getDoc(doc(db, 'buckets', code, 'drawers', user.uid))
    if (!d.exists()) return null
    const slip = await getDoc(doc(db, 'buckets', code, 'slips', d.data().key))
    return slip.exists() ? { shaker: slip.data().shaker, friend: slip.data().friend } : null
  } catch {
    return null
  }
}

/* ---------------- organizer ---------------- */
export async function isOrganizer(code) {
  const user = await ensureUser()
  try {
    return (await getDoc(doc(db, 'buckets', code, 'owners', user.uid))).exists()
  } catch {
    return false
  }
}

export async function unlockBucket(code, password) {
  const user = await ensureUser()
  const snap = await getDoc(bucketRef(code))
  if (!snap.exists()) throw new Error('Bucket not found')
  try {
    await setDoc(doc(db, 'buckets', code, 'owners', user.uid), {
      secret: secretFor(code, password),
      at: serverTimestamp(),
    })
  } catch (e) {
    if (e?.code?.includes('permission-denied')) throw new Error('Wrong bucket password')
    throw friendly(e)
  }
  rememberBucket(code, snap.data().title)
}

export async function lockBucket(code) {
  const user = await ensureUser()
  await deleteDoc(doc(db, 'buckets', code, 'owners', user.uid)).catch(() => {})
}

/**
 * Organizer only: pre-draw a secret friend for everyone.
 * The organizer's device writes the pairs but can never read them back
 * (see firestore.rules): the organizer only sees their own friend, by drawing.
 * Pass `nextMembers` to change the name list and reshuffle in one go.
 */
export async function sealBucket(code, nextMembers) {
  try {
    const snap = await getDoc(bucketRef(code))
    if (!snap.exists()) throw new Error('Bucket not found')
    const b = snap.data()
    const members = nextMembers ?? b.members
    const drawn = new Set(b.drawnShakers.map(lower))
    if (drawn.size && (nextMembers || b.sealed))
      throw new Error('The draw has already started. Reset the draw to change it.')

    // Buckets from the old draw system: people who already drew keep their friend.
    const fixed = new Map()
    let legacy = null
    if (drawn.size) {
      legacy = await getDocs(sub(code, 'draws'))
      legacy.forEach((d) => fixed.set(lower(d.data().shaker), d.data().friend))
      for (const s of drawn) if (!fixed.has(s)) throw new Error('Some draws are missing. Please reset the draw.')
    }

    const taken = new Set([...fixed.values()].map(lower))
    const shakers = members.filter((m) => !drawn.has(lower(m)))
    const pool = members.filter((m) => !taken.has(lower(m)))
    const pairs = members.length >= 2 ? derange(shakers, pool, fixed) : []
    for (const m of members) if (fixed.has(lower(m))) pairs.push([m, fixed.get(lower(m))])

    // slip ids come from names, so stale slips can be deleted without reading them
    const keep = new Set(pairs.map(([s]) => slipKey(code, s)))
    const ops = []
    for (const m of b.members) {
      const key = slipKey(code, m)
      if (!keep.has(key)) ops.push((batch) => batch.delete(doc(db, 'buckets', code, 'slips', key)))
    }
    for (const [shaker, friend] of pairs)
      ops.push((batch) => batch.set(doc(db, 'buckets', code, 'slips', slipKey(code, shaker)), { shaker, friend }))
    // old readable pairs are moved into secret slips, then removed
    legacy?.forEach((d) => ops.push((batch) => batch.delete(d.ref)))
    await commitChunks(ops, [
      (batch) => batch.update(bucketRef(code), { members, takenFriends: [], sealed: members.length >= 2 }),
    ])
  } catch (e) {
    throw friendly(e)
  }
}

/** Change the name list (only before anyone draws) and reshuffle. */
export const saveMembers = (code, members) => sealBucket(code, members)

export async function updateBucket(code, fields) {
  try {
    await updateDoc(bucketRef(code), fields)
    if (fields.title) rememberBucket(code, fields.title)
  } catch (e) {
    throw friendly(e)
  }
}

export async function resetDraws(code) {
  try {
    const ops = []
    for (const name of ['draws', 'claims', 'drawers']) {
      const snap = await getDocs(sub(code, name))
      snap.forEach((d) => ops.push((batch) => batch.delete(d.ref)))
    }
    await commitChunks(ops, [(batch) => batch.update(bucketRef(code), { drawnShakers: [], takenFriends: [] })])
  } catch (e) {
    throw friendly(e)
  }
  await sealBucket(code) // fresh random pairs
}

export async function changePassword(code, newPassword) {
  if (newPassword.length < 4) throw new Error('Password must be at least 4 characters')
  try {
    const secrets = await getDocs(collection(db, 'buckets', code, 'secrets'))
    const batch = writeBatch(db)
    secrets.forEach((d) => batch.delete(d.ref))
    batch.set(doc(db, 'buckets', code, 'secrets', secretFor(code, newPassword)), { at: serverTimestamp() })
    await batch.commit()
  } catch (e) {
    throw friendly(e)
  }
}

async function deleteBucketDocs(code) {
  const ops = []
  const bucket = await getDoc(bucketRef(code))
  for (const m of bucket.data()?.members ?? []) {
    const key = slipKey(code, m) // slips can't be listed, so delete them by name
    ops.push((batch) => batch.delete(doc(db, 'buckets', code, 'slips', key)))
  }
  for (const name of ['draws', 'claims', 'drawers', 'secrets']) {
    const snap = await getDocs(sub(code, name))
    snap.forEach((d) => ops.push((batch) => batch.delete(d.ref)))
  }
  // owners + bucket last, so the organizer keeps permission until the end
  const owners = await getDocs(sub(code, 'owners'))
  const last = []
  owners.forEach((d) => last.push((batch) => batch.delete(d.ref)))
  last.push((batch) => batch.delete(bucketRef(code)))
  await commitChunks(ops, last)
}

export async function deleteBucket(code) {
  try {
    await deleteBucketDocs(code)
    forgetBucket(code)
  } catch (e) {
    throw friendly(e)
  }
}

/* ---------------- site settings (home page title) ---------------- */
export const DEFAULT_SITE = {
  title: 'Xmas Friend Finder',
  tagline:
    'Create a private bucket for your family, friends or team. Everyone shakes it on their own phone and finds their Secret Friend, with a reveal worth remembering.',
}

export function watchSite(onData) {
  if (!configured) {
    onData(DEFAULT_SITE)
    return () => {}
  }
  return onSnapshot(
    doc(db, 'site', 'settings'),
    (snap) => onData({ ...DEFAULT_SITE, ...(snap.exists() ? snap.data() : {}) }),
    () => onData(DEFAULT_SITE)
  )
}

export async function saveSite({ title, tagline }) {
  try {
    await setDoc(doc(db, 'site', 'settings'), {
      title: title.trim() || DEFAULT_SITE.title,
      tagline: tagline.trim(),
    })
  } catch (e) {
    throw friendly(e)
  }
}

/* ---------------- super admin ---------------- */
export async function adminLogin(email, password) {
  if (!configured) throw new Error('Firebase is not configured')
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password)
  } catch (e) {
    throw friendly(e)
  }
}

export async function adminLogout() {
  await signOut(auth)
}

export async function currentAdminEmail() {
  if (!configured) return null
  await auth.authStateReady()
  const u = auth.currentUser
  return u && !u.isAnonymous ? u.email : null
}

export async function adminListBuckets() {
  try {
    const snap = await getDocs(collection(db, 'buckets'))
    return snap.docs
      .map((d) => ({ code: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
  } catch (e) {
    const err = friendly(e)
    if (err.message === 'Permission denied')
      throw new Error('This account is not the admin. Put its UID in firestore.rules.')
    throw err
  }
}

export async function adminDeleteBucket(code) {
  try {
    await deleteBucketDocs(code)
  } catch (e) {
    throw friendly(e)
  }
}
