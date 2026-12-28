import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { PrepViaxProvider } from './store/PrepViaxContext';
import { ErrorBoundary } from './components/StateViews';
import { AppShell } from './components/AppShell';
import { WelcomePage } from './pages/WelcomePage';
import { AuthPage } from './pages/AuthPage';
import { ProfileSetupPage } from './pages/ProfileSetupPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExamDirectoryPage, ExamSyllabusPage, SyllabusComparePage } from './pages/ExamsPages';
import { MockTestsPage, AssessmentsHistoryPage } from './pages/MockTestsPage';
import { CoursesPage, YouTubeLearningPage } from './pages/LearningPages';
import { NovaCoachPage } from './pages/NovaCoachPage';
import { ATSCheckerPage, ResumeBuilderPage } from './pages/ResumePages';
import { JobExplorerPage, SkillGapPage, CareerPassportPage, ApplicationsPage, BookmarksPage } from './pages/CareerPages';
import { StudyPlannerPage, MistakeNotebookPage, MockInterviewPage, CodingPracticePage, AnalyticsPage } from './pages/PracticePages';
import { CodeCompilerPage } from './pages/CodeCompilerPage';
import { NotificationsPage, AdminDashboardPage } from './pages/SystemPages';

function LandingGate() {
  const [params] = useSearchParams();
  if (params.get('autostart') === '1') {
    return <Navigate to="/dashboard" replace />;
  }
  return <WelcomePage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <PrepViaxProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingGate />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/profile" element={<AppShell><ProfileSetupPage /></AppShell>} />
            <Route path="/profile-setup" element={<AppShell><ProfileSetupPage /></AppShell>} />
            <Route path="/dashboard" element={<AppShell><DashboardPage /></AppShell>} />
            <Route path="/govt-exams" element={<AppShell><ExamDirectoryPage mode="govt" /></AppShell>} />
            <Route path="/private-placement" element={<AppShell><ExamDirectoryPage mode="private" /></AppShell>} />
            <Route path="/syllabus" element={<AppShell><ExamSyllabusPage /></AppShell>} />
            <Route path="/syllabus-compare" element={<AppShell><SyllabusComparePage /></AppShell>} />
            <Route path="/mock-tests" element={<AppShell><MockTestsPage /></AppShell>} />
            <Route path="/assessments" element={<AppShell><AssessmentsHistoryPage /></AppShell>} />
            <Route path="/courses" element={<AppShell><CoursesPage /></AppShell>} />
            <Route path="/youtube-learning" element={<AppShell><YouTubeLearningPage /></AppShell>} />
            <Route path="/nova" element={<AppShell><NovaCoachPage /></AppShell>} />
            <Route path="/ats-checker" element={<AppShell><ATSCheckerPage /></AppShell>} />
            <Route path="/resume-builder" element={<ResumeBuilderPage />} />
            <Route path="/jobs" element={<AppShell><JobExplorerPage /></AppShell>} />
            <Route path="/skill-gap" element={<AppShell><SkillGapPage /></AppShell>} />
            <Route path="/passport" element={<AppShell><CareerPassportPage /></AppShell>} />
            <Route path="/study-planner" element={<AppShell><StudyPlannerPage /></AppShell>} />
            <Route path="/mistakes" element={<AppShell><MistakeNotebookPage /></AppShell>} />
            <Route path="/mock-interview" element={<AppShell><MockInterviewPage /></AppShell>} />
            <Route path="/coding" element={<AppShell><CodingPracticePage /></AppShell>} />
            <Route path="/compiler" element={<AppShell><CodeCompilerPage /></AppShell>} />
            <Route path="/analytics" element={<AppShell><AnalyticsPage /></AppShell>} />
            <Route path="/applications" element={<AppShell><ApplicationsPage /></AppShell>} />
            <Route path="/bookmarks" element={<AppShell><BookmarksPage /></AppShell>} />
            <Route path="/notifications" element={<AppShell><NotificationsPage /></AppShell>} />
            <Route path="/admin" element={<AppShell><AdminDashboardPage /></AppShell>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </PrepViaxProvider>
    </ErrorBoundary>
  );
}
