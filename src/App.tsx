import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import { initGA, trackPageView } from './lib/ga'
import NotFound from './screens/NotFound'
import StageCalculator from './screens/tools/StageCalculator'
import ToppingGuide from './screens/tools/ToppingGuide'
import GrowthCalculator from './screens/tools/GrowthCalculator'
import AppShell from './components/AppShell'
import Onboarding from './screens/Onboarding'
import Login from './screens/Login'
import Home from './screens/Home'
import Explore from './screens/Explore'
import RecipeDetail from './screens/RecipeDetail'
import Search from './screens/Search'
import Scraps from './screens/Scraps'
import My from './screens/My'
import MealPlan from './screens/MealPlan'
import Shopping from './screens/Shopping'
import Roadmap from './screens/Roadmap'
import Diary from './screens/Diary'
import DiaryDay from './screens/DiaryDay'
import Policy from './screens/Policy'
import EventPage from './screens/EventPage'
import { Notices, Support } from './screens/Support'
import AdminShell from './screens/admin/AdminShell'
import Dashboard from './screens/admin/Dashboard'
import { RecipeList, RecipeForm } from './screens/admin/RecipeAdmin'
import CategoryAdmin from './screens/admin/CategoryAdmin'
import IngredientLinkAdmin from './screens/admin/IngredientLinkAdmin'
import BannerAdmin from './screens/admin/BannerAdmin'
import AllergenAdmin from './screens/admin/AllergenAdmin'
import MemberAdmin from './screens/admin/MemberAdmin'
import RecipeStats from './screens/admin/RecipeStats'
import EventAdmin from './screens/admin/EventAdmin'
import NoticeAdmin from './screens/admin/NoticeAdmin'
import SupportAdmin from './screens/admin/SupportAdmin'
import './styles/components.css'

/** 라우트 전환 시 스크롤 상단 리셋 — SPA 기본 미복원으로 중간 스크롤 이월되던 결함 [GH 7/18 #4]
 *  POP(뒤로/앞으로)은 제외 — 탐색 리스트→상세→뒤로의 위치 복원 보존 [G1 ★]
 *  GA page_view도 여기서(타이틀은 useMeta 적용 후 잡히도록 다음 틱) [GH 7/19] */
function ScrollToTop() {
  const { pathname } = useLocation()
  const navType = useNavigationType()
  useEffect(() => { initGA() }, [])
  useEffect(() => {
    if (navType !== 'POP') window.scrollTo(0, 0)
    const t = setTimeout(() => trackPageView(pathname), 300)
    return () => clearTimeout(t)
  }, [pathname]) // eslint-disable-line
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/login" element={<Login />} />
        <Route path="/policy/:doc" element={<Policy />} />
        <Route element={<AppShell />}>
          <Route path="/tools/baby-food-stage" element={<StageCalculator />} />{/* 도구는 셸 하위 — 랜딩→앱 회유 동선 [G0 #12] */}
          <Route path="/tools/allergy-roadmap" element={<Roadmap />} />{/* 로드맵 www 랜딩 — 화면 1벌 재사용 [G0 #13] */}
          <Route path="/tools/topping-guide" element={<ToppingGuide />} />{/* 토핑이유식 SEO 랜딩 [토핑 3단계] */}
          <Route path="/tools/growth-percentile" element={<GrowthCalculator />} />{/* 성장 백분위 [R5b#1, static import 고정 — 프리렌더 lazy 금지 G0 D3] */}
          <Route path="/" element={<Home />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/recipe/:slug" element={<RecipeDetail />} />
          <Route path="/search" element={<Search />} />
          <Route path="/scraps" element={<Scraps />} />
          <Route path="/my" element={<My />} />
          <Route path="/meal-plan" element={<MealPlan />} />
          <Route path="/shopping" element={<Shopping />} />
          <Route path="/roadmap" element={<Roadmap />} />
          <Route path="/diary" element={<Diary />} />
          <Route path="/diary/:date" element={<DiaryDay />} />{/* 하루 페이지 [다이어리 v2] */}
          <Route path="/event/:slug" element={<EventPage />} />
          <Route path="/notices" element={<Notices />} />
          <Route path="/support" element={<Support />} />
        </Route>
        <Route path="/admin" element={<AdminShell />}>
          <Route index element={<Dashboard />} />
          <Route path="recipes" element={<RecipeList />} />
          <Route path="recipes/:id" element={<RecipeForm />} />
          <Route path="categories" element={<CategoryAdmin />} />
          <Route path="ingredients" element={<IngredientLinkAdmin />} />
          <Route path="banners" element={<BannerAdmin />} />
          <Route path="allergens" element={<AllergenAdmin />} />
          <Route path="members" element={<MemberAdmin />} />
          <Route path="recipe-stats" element={<RecipeStats />} />
          <Route path="events" element={<EventAdmin />} />
          <Route path="notices" element={<NoticeAdmin />} />
          <Route path="support" element={<SupportAdmin />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}
