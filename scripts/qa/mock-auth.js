// QA-only stand-in for src/auth.js (enabled with VELA_QA=1). Never bundled in production.
const user = {uid: 'me', getIdToken: async () => 'qa-token'};
export const auth = {currentUser: user};
export const persistAuthSession = async () => {};
export function onAuthStateChanged(_auth, callback) {setTimeout(() => callback(localStorage.getItem('qa.signedOut') ? null : user), 0); return () => {};}
export const signInWithEmailAndPassword = async () => {localStorage.removeItem('qa.signedOut'); location.reload();};
export const createUserWithEmailAndPassword = signInWithEmailAndPassword;
export const sendPasswordResetEmail = async () => {};
export const signOut = async () => {localStorage.setItem('qa.signedOut', '1');};
