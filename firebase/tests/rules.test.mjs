import { after, before, beforeEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";

import {
  deleteDoc,
  doc,
  getDoc,
  setDoc
} from "firebase/firestore";

import {
  deleteObject,
  getBytes,
  ref,
  uploadBytes
} from "firebase/storage";

const here = dirname(fileURLToPath(import.meta.url));
const projectId = "demo-peymaneh-rules";

let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync(join(here, "..", "firestore.rules"), "utf8")
    },
    storage: {
      rules: readFileSync(join(here, "..", "storage.rules"), "utf8")
    }
  });
});

beforeEach(async () => {
  await Promise.all([
    testEnv.clearFirestore(),
    testEnv.clearStorage()
  ]);
});

after(async () => {
  await testEnv?.cleanup();
});

test("Firestore permits a user to manage only their own data", async () => {
  const owner = testEnv.authenticatedContext("user-a").firestore();
  const otherUser = testEnv.authenticatedContext("user-b").firestore();
  const recipePath = "users/user-a/recipes/recipe-1";
  const recipe = doc(owner, recipePath);

  await assertSucceeds(setDoc(recipe, { title: "Test recipe" }));
  await assertSucceeds(getDoc(recipe));
  await assertSucceeds(setDoc(recipe, { title: "Updated recipe" }));

  await assertFails(getDoc(doc(otherUser, recipePath)));
  await assertFails(setDoc(
    doc(otherUser, "users/user-a/recipes/recipe-2"),
    { title: "Cross-account write" }
  ));
  await assertFails(deleteDoc(doc(otherUser, recipePath)));

  await assertSucceeds(deleteDoc(recipe));
});

test("Firestore owner rules cover collections, settings, and metadata", async () => {
  const owner = testEnv.authenticatedContext("user-a").firestore();
  const otherUser = testEnv.authenticatedContext("user-b").firestore();

  const ownerPaths = [
    "users/user-a/collections/collection-1",
    "users/user-a/settings/prefs",
    "users/user-a/metadata/migration"
  ];

  for (const path of ownerPaths) {
    await assertSucceeds(setDoc(doc(owner, path), { value: "owner-data" }));
    await assertSucceeds(getDoc(doc(owner, path)));
    await assertFails(getDoc(doc(otherUser, path)));
    await assertFails(setDoc(doc(otherUser, path), { value: "intrusion" }));
  }
});

test("Firestore denies unauthenticated access and profile deletion", async () => {
  const unauthenticated = testEnv.unauthenticatedContext().firestore();
  const owner = testEnv.authenticatedContext("user-a").firestore();
  const profilePath = "users/user-a";

  await assertFails(getDoc(doc(unauthenticated, profilePath)));
  await assertFails(setDoc(doc(unauthenticated, "users/user-a/recipes/x"), {}));

  await assertSucceeds(setDoc(doc(owner, profilePath), { created: true }));
  await assertFails(deleteDoc(doc(owner, profilePath)));
});

test("Storage permits private image uploads only for the owning UID", async () => {
  const owner = testEnv.authenticatedContext("user-a").storage();
  const otherUser = testEnv.authenticatedContext("user-b").storage();
  const path = "users/user-a/recipes/recipe-1/cover.png";
  const ownerRef = ref(owner, path);
  const bytes = Uint8Array.from([137, 80, 78, 71]);

  await assertSucceeds(uploadBytes(ownerRef, bytes, {
    contentType: "image/png"
  }));
  await assertSucceeds(getBytes(ownerRef));

  await assertFails(getBytes(ref(otherUser, path)));
  await assertFails(uploadBytes(ref(otherUser, path), bytes, {
    contentType: "image/png"
  }));
  await assertFails(deleteObject(ref(otherUser, path)));
  await assertSucceeds(deleteObject(ownerRef));
});

test("Storage rejects unauthenticated, unsupported, and oversized uploads", async () => {
  const owner = testEnv.authenticatedContext("user-a").storage();
  const unauthenticated = testEnv.unauthenticatedContext().storage();

  await assertFails(uploadBytes(
    ref(unauthenticated, "users/user-a/recipes/r1/unauth.png"),
    Uint8Array.from([1, 2, 3]),
    { contentType: "image/png" }
  ));

  await assertFails(uploadBytes(
    ref(owner, "users/user-a/recipes/r1/document.pdf"),
    Uint8Array.from([1, 2, 3]),
    { contentType: "application/pdf" }
  ));

  await assertFails(uploadBytes(
    ref(owner, "users/user-a/recipes/r1/too-large.png"),
    new Uint8Array(8 * 1024 * 1024 + 1),
    { contentType: "image/png" }
  ));
});
