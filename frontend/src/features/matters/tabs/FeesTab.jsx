import { Finance } from "../../finance/Finance.jsx";
import { api } from "../../../shared/api.js";

export function FeesTab({
  act,
  detail,
  form,
  refresh,
  role,
  session,
  setDialog,
  tab,
}) {
  return (
    tab === "Fees" && (
      <Finance
        detail={detail}
        role={role}
        demo={session.demo}
        api={api}
        refresh={refresh}
        form={form}
        act={act}
        dialog={setDialog}
      />
    )
  );
}
