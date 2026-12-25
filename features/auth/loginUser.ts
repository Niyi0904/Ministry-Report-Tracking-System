import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "@/lib/firebase/auth";
import { AppDispatch } from "@/app/redux/store";
import {
  loginStart,
  loginSuccess,
  loginFailure,
} from "@/app/redux/features/auth/authSlice";
import { getDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase/firestore";
import createSession from "@/lib/apis/api-session";

interface LoginPayload {
  email: string;
  password: string;
}

export const loginUser = async (
  payload: LoginPayload,
  dispatch: AppDispatch
) => {
  try {
    dispatch(loginStart());

    const userCredential = await signInWithEmailAndPassword(
      auth,
      payload.email,
      payload.password
    );

    const user = userCredential.user;

    const [docSnap] = await Promise.all([
      getDoc(doc(db, "users", user.uid)).catch(() => null),
      createSession(),
    ]);

    const data = docSnap?.exists() ? docSnap.data() : {};
    const status = data.status || "member";

    dispatch(
      loginSuccess({
        uid: user.uid,
        email: user.email || "",
        displayName: data.displayName || "",
        photoURL: data.photoUrl || "",
        status,
      })
    );

    window.location.replace("/dashboard");
  } catch (error: any) {
    dispatch(loginFailure(error?.message || "Login failed"));
  }
};
