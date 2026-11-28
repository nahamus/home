// The parts of the Firebase SDK the board uses, bundled into ../lib/firebase.js (npm run build).
// Firestore Lite: plain REST reads/writes, no realtime listeners, a fraction of the size.
export { initializeApp } from "firebase/app";
export { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
export { getFirestore, collection, doc, getDocs, setDoc, deleteDoc, serverTimestamp } from "firebase/firestore/lite";
