import { createBrowserRouter, Navigate } from "react-router";
import { RoomsLayout } from "@/features/rooms/RoomsLayout";
import { ExplorePage, MyRoomsPage } from "@/features/rooms/ExplorePage";
import { RoomPreviewPage } from "@/features/rooms/RoomPreviewPage";
import { FocusRoomPage } from "@/features/rooms/FocusRoomPage";
import { StudyHistoryPage } from "@/features/history/StudyHistoryPage";
import { ProtectedRoute } from "@/auth/ProtectedRoute";

import { RootLayout } from "@/layouts/RootLayout";
import { LandingPage } from "./landing/LandingPage";
import { LoginPage } from "./authentication/LoginPage";
import { RegisterPage } from "./authentication/RegisterPage";
import { ForgotPasswordPage } from "./authentication/ForgotPasswordPage";

export const router = createBrowserRouter([
  {
    element: <ProtectedRoute />,
    children: [
      { path: "/dashboard", element: <Navigate to="/rooms" replace /> },
      {
        element: <RoomsLayout />,
        children: [
          { path: "/rooms", element: <ExplorePage /> },
          { path: "/rooms/:roomId/preview", element: <RoomPreviewPage /> },
          { path: "/rooms/:roomId", element: <FocusRoomPage /> },
          { path: "/my-rooms", element: <MyRoomsPage /> },
          { path: "/history", element: <StudyHistoryPage /> },
        ],
      },
    ],
  },
  {
    path: "/",
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: <LandingPage />,
      },
      {
        path: "/login",
        element: <LoginPage />,
      },
      {
        path: "/register",
        element: <RegisterPage />,
      },
      {
        path: "/forgot-password",
        element: <ForgotPasswordPage />,
      },
    ],
  },

  {
    path: "*",
    element: (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6">
        <h1 className="text-4xl font-extrabold text-[var(--color-text)]">
          404
        </h1>
        <p className="text-[var(--color-text-muted)] mt-2">
          Trang không tồn tại.
        </p>
        <a href="/" className="btn btn-primary mt-4">
          Về trang chủ
        </a>
      </div>
    ),
  },
]);
