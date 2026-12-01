import React, { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { BottomNav, HeoriLogo } from './components/CommonUI';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAComponents';
import { AppProvider, useAppStore } from './hooks/useAppStore';
import { AnalysisPage } from './pages/main/AnalysisPage';
import { HomePage } from './pages/main/HomePage';
import { PostureCheckPage } from './pages/main/PostureCheckPage';
import { ProfilePage } from './pages/main/ProfilePage';
import { WorkoutPage } from './pages/main/WorkoutPage';
import { AnalyzingScreen } from './pages/onboarding/AnalyzingScreen';
import { FitnessChoiceScreen } from './pages/onboarding/FitnessChoiceScreen';
import { FitnessInputScreen } from './pages/onboarding/FitnessInputScreen';
import { FitnessResultScreen } from './pages/onboarding/FitnessResultScreen';
import { FitnessSurveyScreen } from './pages/onboarding/FitnessSurveyScreen';
import { GoalSettingScreen } from './pages/onboarding/GoalSettingScreen';
import { LoginScreen } from './pages/onboarding/LoginScreen';
import { OnboardingCompleteScreen } from './pages/onboarding/OnboardingCompleteScreen';
import { PostureCaptureScreen } from './pages/onboarding/PostureCaptureScreen';
import { PostureDetailScreen } from './pages/onboarding/PostureDetailScreen';
import { PostureResultScreen } from './pages/onboarding/PostureResultScreen';
import { SeniorSimulationScreen } from './pages/SeniorSimulationScreen';
import { WelcomeScreen } from './pages/onboarding/WelcomeScreen';
import { WorkoutRecommendScreen } from './pages/onboarding/WorkoutRecommendScreen';

const AppShell: React.FC = () => {
  const { state, authReady, setActiveTab, setOnboardingStep } = useAppStore();

  useEffect(() => {
    try {
      registerSW({ immediate: true });
    } catch {
      // Service worker registration may be skipped in restricted preview contexts
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (!state.isAuthenticated) {
        try {
          window.history.replaceState(
            { heoriAuth: 'logged_out' },
            '',
            window.location.pathname + window.location.search + window.location.hash
          );
        } catch {
          // ignore
        }
        if (state.onboardingStep !== 'welcome' && state.onboardingStep !== 'login') {
          setOnboardingStep('login');
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [setOnboardingStep, state.isAuthenticated, state.onboardingStep]);

  const renderContent = () => {
    if (!authReady) {
      return (
        <div className="min-h-dvh flex flex-col items-center justify-center gap-4 px-6 bg-gradient-to-b from-[#EFFAF1] to-[#F7FCF8]">
          <HeoriLogo size="lg" />
          <div className="flex items-center gap-2 text-[13px] font-medium text-[#5A7062]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1F7A4C]" />
            <span>계정 정보를 불러오는 중이에요...</span>
          </div>
        </div>
      );
    }

    if (!state.isAuthenticated) {
      return state.onboardingStep === 'welcome' ? <WelcomeScreen /> : <LoginScreen />;
    }

    if (!state.hasCompletedOnboarding) {
      switch (state.onboardingStep) {
        case 'welcome':
          return <WelcomeScreen />;
        case 'login':
          return <LoginScreen />;
        case 'capture_front':
          return <PostureCaptureScreen view="front" />;
        case 'capture_side':
          return <PostureCaptureScreen view="side" />;
        case 'analyzing':
          return <AnalyzingScreen />;
        case 'posture_result':
          return <PostureResultScreen />;
        case 'posture_detail':
          return <PostureDetailScreen />;
        case 'senior_simulation':
          return <SeniorSimulationScreen mode="onboarding" />;
        case 'fitness_choice':
          return <FitnessChoiceScreen />;
        case 'fitness_input':
          return <FitnessInputScreen />;
        case 'fitness_survey':
          return <FitnessSurveyScreen />;
        case 'goal_setting':
          return <GoalSettingScreen />;
        case 'fitness_result':
          return <FitnessResultScreen />;
        case 'workout_recommend':
          return <WorkoutRecommendScreen />;
        case 'onboarding_done':
          return <OnboardingCompleteScreen />;
        default:
          return <WelcomeScreen />;
      }
    }

    return (
      <div className="min-h-dvh flex-1 flex flex-col justify-between bg-[#F3FBF5]">
        <main className="flex-1 pb-4">
          {state.activeTab === 'home' && <HomePage />}
          {state.activeTab === 'analysis' && <AnalysisPage />}
          {state.activeTab === 'workout' && <WorkoutPage />}
          {state.activeTab === 'posture_check' && <PostureCheckPage />}
          {state.activeTab === 'profile' && <ProfilePage />}
        </main>
        <BottomNav activeTab={state.activeTab} onChangeTab={setActiveTab} />
      </div>
    );
  };

  return (
    <div className="min-h-dvh w-full bg-[#E8F6EC] flex justify-center overflow-x-clip">
      <OfflineIndicator />
      <div className="w-full max-w-[460px] md:max-w-[468px] min-h-dvh bg-[#F4FBF6] shadow-[0_14px_45px_rgba(27,122,70,0.12)] relative flex flex-col overflow-x-clip">
        {renderContent()}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
