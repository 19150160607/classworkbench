/* 初始化数据：空白班级，仅保留学校班级设置与角色定义，业务数据由用户逐条录入 */
(function () {
  'use strict';
  const App = window.App;
  const U = App.U;

  function build() {
    const now = U.now();
    return {
      meta: { version: 2, createdAt: now, updatedAt: now, seeded: false },
      settings: {
        school: '成都教科院附中（成都高新中学）一街校区',
        className: '初2026级4班',
        classCode: '',
        grade: '初2026级',
        year: '2026-2027',
        term: '第一学期',
        week: '第1教学周',
        teacherName: '待填写',
        pageSize: 20,
        currentRole: 'homeroom'
      },
      roles: JSON.parse(JSON.stringify(App.DB.DEFAULT_ROLES)),
      students: [],
      conduct: [],
      violations: [],
      talks: [],
      growth: [],
      eduPlans: [],
      learning: [],
      trainings: [],
      approvals: [],
      messages: [],
      documents: [],
      leaders: [],
      homework: [],
      exams: [],
      scores: [],
      logs: []
    };
  }

  App.Seed = { build };
})();
