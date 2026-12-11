/**
 * Firebase Service Module for NEON APEX
 * Handles Anonymous Auth, real-time Top-10 Global Leaderboard via onSnapshot,
 * transaction-safe personal best updates, and CLOUD/OFFLINE status tracking.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-analytics.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBSsKhBGY0SdoO8kwQEA77evGJ5miayxlY',
  authDomain: 'bike-racing-e79fd.firebaseapp.com',
  projectId: 'bike-racing-e79fd',
  storageBucket: 'bike-racing-e79fd.firebasestorage.app',
  messagingSenderId: '836720000502',
  appId: '1:836720000502:web:9fe92cfca81de0d1789bd7',
  measurementId: 'G-Y5X58GGY4L'
};

const LEADERBOARD_COLLECTION = 'leaderboard';
const TOP_LIMIT = 10;

export const FirebaseService = (() => {
  let app = null;
  let auth = null;
  let db = null;
  let currentUser = null;
  let status = 'offline'; // 'connecting' | 'cloud' | 'offline'
  let statusDetail = 'Initializing';
  let topLeaderboard = [];
  let cloudBestScore = null;
  let unsubTop = null;
  let unsubSelf = null;
  let initialized = false;

  const listeners = {
    onStatusChange: null,
    onLeaderboardChange: null,
    onPersonalBestChange: null
  };

  function setStatus(nextStatus, detail = '') {
    status = nextStatus;
    statusDetail = detail;
    if (listeners.onStatusChange) {
      listeners.onStatusChange({
        status,
        detail: statusDetail,
        uid: currentUser ? currentUser.uid : null
      });
    }
  }

  function cleanupFirestoreListeners() {
    if (unsubTop) {
      unsubTop();
      unsubTop = null;
    }
    if (unsubSelf) {
      unsubSelf();
      unsubSelf = null;
    }
  }

  function subscribeToLeaderboard(uid) {
    cleanupFirestoreListeners();
    if (!db || !uid) return;

    const topQuery = query(
      collection(db, LEADERBOARD_COLLECTION),
      orderBy('bestScore', 'desc'),
      limit(TOP_LIMIT)
    );

    unsubTop = onSnapshot(
      topQuery,
      (snapshot) => {
        topLeaderboard = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            uid: docSnap.id,
            playerName: typeof data.playerName === 'string' ? data.playerName : 'RIDER',
            bestScore: Number(data.bestScore) || 0,
            updatedAtMs:
              data.updatedAt && typeof data.updatedAt.toMillis === 'function'
                ? data.updatedAt.toMillis()
                : null
          };
        });

        if (navigator.onLine !== false) {
          setStatus('cloud', 'Firestore Live');
        }
        if (listeners.onLeaderboardChange) {
          listeners.onLeaderboardChange(topLeaderboard);
        }
      },
      (err) => {
        console.warn('[FirebaseService] Leaderboard snapshot error:', err?.code || err?.message);
        setStatus('offline', err?.code || 'Firestore unavailable');
      }
    );

    const selfRef = doc(db, LEADERBOARD_COLLECTION, uid);
    unsubSelf = onSnapshot(
      selfRef,
      (docSnap) => {
        cloudBestScore = docSnap.exists() ? Number(docSnap.data().bestScore) || 0 : 0;
        if (listeners.onPersonalBestChange) {
          listeners.onPersonalBestChange(cloudBestScore);
        }
      },
      (err) => {
        console.warn('[FirebaseService] User personal best listener error:', err?.code || err?.message);
      }
    );
  }

  async function init(callbacks = {}) {
    Object.assign(listeners, callbacks);
    if (initialized) return;
    initialized = true;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline', 'Browser offline');
    } else {
      setStatus('connecting', 'Connecting to Firebase...');
    }

    try {
      app = initializeApp(firebaseConfig);
      auth = getAuth(app);
      db = getFirestore(app);

      isAnalyticsSupported()
        .then((supported) => {
          if (supported) getAnalytics(app);
        })
        .catch(() => {});

      window.addEventListener('online', () => {
        if (currentUser && db) {
          setStatus('cloud', 'Firestore Live');
          subscribeToLeaderboard(currentUser.uid);
        }
      });

      window.addEventListener('offline', () => {
        setStatus('offline', 'Network offline');
      });

      onAuthStateChanged(auth, async (user) => {
        if (user) {
          currentUser = user;
          if (navigator.onLine === false) {
            setStatus('offline', 'Network offline');
          } else {
            subscribeToLeaderboard(user.uid);
          }
          return;
        }

        currentUser = null;
        cloudBestScore = null;
        cleanupFirestoreListeners();

        try {
          await signInAnonymously(auth);
        } catch (authErr) {
          console.warn('[FirebaseService] Anonymous sign-in failed:', authErr?.code || authErr?.message);
          setStatus('offline', authErr?.code || 'Auth unavailable');
        }
      });
    } catch (err) {
      console.warn('[FirebaseService] Initialization failed:', err?.message || err);
      setStatus('offline', 'Firebase init failed');
    }
  }

  /**
   * Atomically creates or updates the authenticated player's leaderboard doc
   * ONLY when score strictly exceeds their current Firestore bestScore.
   */
  async function submitBestScore(playerName, score) {
    const intScore = Math.round(Number(score) || 0);
    if (intScore <= 0) {
      return { updated: false, isNewBest: false, reason: 'zero_score' };
    }

    if (!db || !currentUser || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return { updated: false, isNewBest: false, reason: 'offline' };
    }

    // Avoid unnecessary Firestore transaction if we already know this run didn't beat cloud PB
    if (cloudBestScore !== null && intScore <= cloudBestScore) {
      return { updated: false, isNewBest: false, bestScore: cloudBestScore };
    }

    const cleanName = String(playerName || 'RIDER').trim().toUpperCase().slice(0, 14);
    const safeName = cleanName.length >= 2 ? cleanName : 'RIDER';
    const userRef = doc(db, LEADERBOARD_COLLECTION, currentUser.uid);

    try {
      const txResult = await runTransaction(db, async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists()) {
          tx.set(userRef, {
            playerName: safeName,
            bestScore: intScore,
            updatedAt: serverTimestamp()
          });
          return { updated: true, isNewBest: true, bestScore: intScore };
        }

        const prevBest = Number(snap.data().bestScore) || 0;
        if (intScore > prevBest) {
          tx.update(userRef, {
            playerName: safeName,
            bestScore: intScore,
            updatedAt: serverTimestamp()
          });
          return { updated: true, isNewBest: true, bestScore: intScore };
        }

        return { updated: false, isNewBest: false, bestScore: prevBest };
      });

      if (txResult.bestScore !== undefined) {
        cloudBestScore = txResult.bestScore;
        if (listeners.onPersonalBestChange) {
          listeners.onPersonalBestChange(cloudBestScore);
        }
      }

      setStatus('cloud', 'Firestore Live');
      return txResult;
    } catch (err) {
      console.warn('[FirebaseService] Score transaction failed:', err?.code || err?.message);
      if (err?.code === 'unavailable' || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        setStatus('offline', 'Firestore offline');
      }
      return { updated: false, isNewBest: false, reason: err?.code || 'transaction_failed' };
    }
  }

  return {
    init,
    submitBestScore,
    getStatus: () => status,
    getStatusDetail: () => statusDetail,
    getUid: () => (currentUser ? currentUser.uid : null),
    getTopLeaderboard: () => topLeaderboard,
    getCloudBestScore: () => cloudBestScore
  };
})();
