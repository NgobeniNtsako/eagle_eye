import { useEffect, useState } from "react";
import "@/App.css";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/sonner";
import SiteLayout from "@/components/site/SiteLayout";
import { BrandLoader } from "@/components/site/BrandLoader";
import Home from "@/pages/Home";
import CategoryPage from "@/pages/CategoryPage";
import ArticlePage from "@/pages/ArticlePage";
import SearchPage from "@/pages/SearchPage";
import About from "@/pages/About";
import NotFound from "@/pages/NotFound";
import { AuthProvider } from "@/desk/auth";
import DeskLayout from "@/desk/DeskLayout";
import { Login, ResetPassword } from "@/desk/Login";
import Dashboard from "@/desk/Dashboard";
import Articles from "@/desk/Articles";
import Editor from "@/desk/Editor";
import Media from "@/desk/Media";
import { Settings, Subscribers } from "@/desk/Misc";
import Users from "@/desk/Users";

// Electron loads the build from file://, so it uses hash routing and opens straight into the desk.
const IS_DESKTOP = window.location.protocol === "file:";
const Router = IS_DESKTOP ? HashRouter : BrowserRouter;

const Intro = () => {
  const [show, setShow] = useState(!sessionStorage.getItem("ee_intro"));
  useEffect(() => { if (show) { const t = setTimeout(() => { setShow(false); sessionStorage.setItem("ee_intro", "1"); }, 1300); return () => clearTimeout(t); } }, [show]);
  return show ? <BrandLoader full label="Eagle Mining Eye Projects" /> : null;
};

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Router>
        <Intro />
        <AuthProvider>
          <Routes>
            {IS_DESKTOP ? <Route path="/" element={<Navigate to="/desk" replace />} /> : (
              <Route element={<SiteLayout />}>
                <Route path="/" element={<Home />} />
                <Route path="/category/:slug" element={<CategoryPage />} />
                <Route path="/news/:slug" element={<ArticlePage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/about" element={<About />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            )}
            <Route path="/desk/login" element={<Login />} />
            <Route path="/desk/reset" element={<ResetPassword />} />
            <Route path="/desk" element={<DeskLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="articles" element={<Articles />} />
              <Route path="editor/:key" element={<Editor />} />
              <Route path="media" element={<Media />} />
              <Route path="subscribers" element={<Subscribers />} />
              <Route path="settings" element={<Settings />} />
              <Route path="users" element={<Users />} />
            </Route>
          </Routes>
        </AuthProvider>
        <Toaster position="bottom-right" richColors />
      </Router>
    </MotionConfig>
  );
}

export default App;
