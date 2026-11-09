import { AuthProvider, useAuth } from "@/src/context/AuthContext";
import { store } from "@/src/store/store";
import { Redirect, Slot, useSegments } from "expo-router";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Provider } from "react-redux";

function AuthenticatedRoutes() {
  const { token, user, isLoading } = useAuth();
  const segments = useSegments();
  if (isLoading) return null;
  if (token && user?.firstLogin && !segments.some(segment => String(segment) === "ChangePassword")) {
    return <Redirect href="/(auth)/ChangePassword" />;
  }
  return <Slot />;
}

export default function RootLayout() {
  return (
    <Provider store={store}>
      <AuthProvider>
        <SafeAreaProvider>
          <AuthenticatedRoutes />
        </SafeAreaProvider>
      </AuthProvider>
    </Provider>
  );
}
