// =====================================================
//  firebase.js – Firebase init (compat SDK)
//  Auth + Firestore are available as window globals
// =====================================================

const firebaseConfig = {
    apiKey: "AIzaSyCo40GfMbGyDOKpelPVIxbKGTth14dFdfU",
    authDomain: "my-first-project-5a00e.firebaseapp.com",
    projectId: "my-first-project-5a00e",
    storageBucket: "my-first-project-5a00e.firebasestorage.app",
    messagingSenderId: "1089890311452",
    appId: "1:1089890311452:web:001e057d67b2895d1c6ed9",
    measurementId: "G-BVKF0FECB6"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();
const provider = new firebase.auth.GoogleAuthProvider();
