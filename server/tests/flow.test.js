const { request, app, bearer, worker, owner, register, postJob, BASE } = require('./helpers');

describe('job map locations', () => {
  test('nearby and detail responses expose the posted latitude and longitude', async () => {
    const shop = await register(owner('9000000001'));
    const person = await register(worker('9000000011'));
    const location = { lat: BASE.lat + 0.005, lng: BASE.lng };
    const created = await postJob(shop.token, { location });

    expect(created.status).toBe(201);

    const nearby = await request(app)
      .get('/api/jobs/nearby')
      .query({ lat: BASE.lat, lng: BASE.lng })
      .set(bearer(person.token));
    expect(nearby.status).toBe(200);
    expect(nearby.body.find((job) => job._id === created.body._id)?.location).toEqual(location);

    const workerDetail = await request(app)
      .get(`/api/jobs/${created.body._id}`)
      .set(bearer(person.token));
    expect(workerDetail.status).toBe(200);
    expect(workerDetail.body.location).toEqual(location);

    const ownerDetail = await request(app)
      .get(`/api/jobs/${created.body._id}`)
      .set(bearer(shop.token));
    expect(ownerDetail.status).toBe(200);
    expect(ownerDetail.body.location).toEqual(location);
  });
});
