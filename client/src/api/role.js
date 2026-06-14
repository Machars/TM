import request from './request'

export const roleApi = {
  getList() { return request.get('/roles') },
  create(data) { return request.post('/roles', data) },
  update(id, data) { return request.put(`/roles/${id}`, data) },
  remove(id) { return request.delete(`/roles/${id}`) }
}
