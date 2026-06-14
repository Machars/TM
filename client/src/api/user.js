import request from './request'

export const userApi = {
  getList(params) { return request.get('/users', { params }) },
  create(data) { return request.post('/users', data) },
  update(id, data) { return request.put(`/users/${id}`, data) },
  remove(id) { return request.delete(`/users/${id}`) },
  getRoleOptions() { return request.get('/users/roles/options') },
  // 按角色编码获取用户（仓库出入库选人用）
  getByRole(roleCode) { return request.get(`/users/by-role/${roleCode}`) }
}
