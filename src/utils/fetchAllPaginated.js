import { currentAccessEpoch, assertCurrentAccess } from '../permissions/accessEpoch';
export const fetchAllPaginated = async (fetchPage, filters = {}, pageSize = 500) => {
  const epoch = currentAccessEpoch();
  const allRows = [];
  let page = 1;
  let totalPages = 1;

  do {
    assertCurrentAccess(epoch);
    const response = await fetchPage({ ...filters, page, limit: pageSize });
    assertCurrentAccess(epoch);
    const rows = Array.isArray(response?.data?.data) ? response.data.data : [];
    allRows.push(...rows);

    const reportedPages = Number(response?.data?.meta?.total_pages || 0);
    totalPages = reportedPages > 0 ? reportedPages : 1;
    page += 1;
  } while (page <= totalPages);

  return allRows;
};

export default fetchAllPaginated;
