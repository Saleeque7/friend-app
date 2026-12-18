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
const MY_DRAWS = 'xff-my-draws'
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
export const myDraws = (code) => read(MY_DRAWS, {})[code] || []
export function rememberDraw(code, pair) {
  const all = read(MY_DRAWS, {})
  all[code] = [...(all[code] || []).filter((p) => p.shaker !== pair.shaker), pair]
  localStorage.setItem(MY_DRAWS, JSON.stringify(all))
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
      takenFriends: [],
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
 * Draw a friend for `shaker` inside a transaction so two people drawing at
 * the same moment can never get the same name.
 */
export async function drawFriend(code, shaker) {
  await ensureUser()
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(bucketRef(code))
      if (!snap.exists()) throw new Error('Bucket not found')
      const b = snap.data()
      const drawn = new Set(b.drawnShakers.map(lower))
      const taken = new Set(b.takenFriends.map(lower))
      if (!b.members.includes(shaker)) throw new Error('Name is not in this bucket')
      if (drawn.has(lower(shaker))) throw new Error(`${shaker} has already found a friend`)

      const pool = b.members.filter((m) => !taken.has(lower(m)))
      let candidates = pool.filter((m) => lower(m) !== lower(shaker))
      if (!candidates.length) throw new Error(`No names left for ${shaker}`)

      // never leave the last person with only their own name
      const others = b.members.filter((m) => !drawn.has(lower(m)) && lower(m) !== lower(shaker))
      if (others.length === 1 && pool.length === 2) {
        const forced = candidates.find((m) => lower(m) === lower(others[0]))
        if (forced) candidates = [forced]
      }
      const friend = candidates[randomIndex(candidates.length)]

      tx.update(bucketRef(code), {
        drawnShakers: [...b.drawnShakers, shaker],
        // sorted so the order never reveals who picked whom
        takenFriends: [...b.takenFriends, friend].sort((a, c) => a.localeCompare(c)),
      })
      tx.set(doc(collection(db, 'buckets', code, 'draws')), {
        shaker,
        friend,
        at: serverTimestamp(),
      })
      return { shaker, friend }
    })
  } catch (e) {
    throw friendly(e)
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

/** Live list of pairs (organizer only). */
export function watchDraws(code, onData, onError) {
  return onSnapshot(
    collection(db, 'buckets', code, 'draws'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      list.sort((a, b) => (a.at?.toMillis?.() ?? 0) - (b.at?.toMillis?.() ?? 0))
      onData(list)
    },
    (e) => onError(friendly(e))
  )
}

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
    const draws = await getDocs(collection(db, 'buckets', code, 'draws'))
    const batch = writeBatch(db)
    draws.forEach((d) => batch.delete(d.ref))
    batch.update(bucketRef(code), { drawnShakers: [], takenFriends: [] })
    await batch.commit()
  } catch (e) {
    throw friendly(e)
  }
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
  const batch = writeBatch(db)
  for (const sub of ['draws', 'secrets', 'owners']) {
    const snap = await getDocs(collection(db, 'buckets', code, sub))
    snap.forEach((d) => batch.delete(d.ref))
  }
  batch.delete(bucketRef(code))
  await batch.commit()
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
