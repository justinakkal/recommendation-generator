import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./common/components/Layout";
import { AmEmailProvider } from "./common/context/AmEmailContext";
import { CampaignHomePage } from "./features/campaigns/pages/CampaignHomePage";
import { RunViewPage } from "./features/runs/pages/RunViewPage";
import { SelectCampaignPage } from "./features/campaigns/pages/SelectCampaignPage";

export function App() {
  return (
    <AmEmailProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<SelectCampaignPage />} />
            <Route path="campaigns/:code" element={<CampaignHomePage />} />
            <Route
              path="campaigns/:code/run/:runId"
              element={<RunViewPage />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AmEmailProvider>
  );
}