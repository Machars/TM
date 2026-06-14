import request from './request'

export const permissionApi = {
  getList() { return request.get('/permissions') },
  create(data) { return request.post('/permissions', data) },
  update(id, data) { return request.put(`/permissions/${id}`, data) },
  remove(id) { return request.delete(`/permissions/${id}`) }
}
