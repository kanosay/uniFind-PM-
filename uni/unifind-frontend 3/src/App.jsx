import { Routes, Route, useLocation } from "react-router-dom";
import AuthModal from "./components/AuthModal.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import Footer from "./components/Footer.jsx";
import Header from "./components/Header.jsx";
import UniversityList from "./pages/UniversityList.jsx";
import UniversityDetail from "./pages/UniversityDetail.jsx";
import Compare from "./pages/Compare.jsx";
import CareerTest from "./pages/CareerTest.jsx";
import TestResults from "./pages/TestResults.jsx";
import { AuthProvider, useAuth } from "./AuthContext.jsx";
import { SavedProvider } from "./SavedContext.jsx";
import Saved from "./pages/Saved.jsx";
import Blog from "./pages/Blog.jsx";
import BlogPost from "./pages/BlogPost.jsx";

// Rendered at the top level: inside a .card, the card's hover transform would trap the fixed overlay.
function AuthDialog() {
  const { authMode, closeAuth } = useAuth();
  return <AuthModal isOpen={authMode !== null} onClose={closeAuth} initialMode={authMode ?? "login"} />;
}

export default function App() {
  const { pathname } = useLocation();
  return (
    <AuthProvider>
      <SavedProvider>
      <Header />
      <ErrorBoundary key={pathname}>
      <Routes>
        <Route path="/" element={<UniversityList />} />
        <Route path="/universities/:id" element={<UniversityDetail />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/saved" element={<Saved />} />
        <Route path="/blog" element={<Blog />} />
        <Route path="/blog/:id" element={<BlogPost />} />
        <Route path="/test" element={<CareerTest />} />
        <Route path="/test/results" element={<TestResults />} />
        <Route path="*" element={<main className="wrap"><h1>Page not found</h1></main>} />
      </Routes>
      </ErrorBoundary>
      <Footer />
      <AuthDialog />
      </SavedProvider>
    </AuthProvider>
  );
}
