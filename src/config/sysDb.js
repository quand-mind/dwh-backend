export const getSysDbName = () => {
  const dbName = (process.env.DB_NAME || '').trim().replace(/^['"]|['"]$/g, '');
  return dbName.toLowerCase() === 'dwh_test' ? 'Sis2000_QA' : 'Sis2000';
};

export default getSysDbName;
