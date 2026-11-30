"""
Pagination classes for the FWG Service Desk API.
"""
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


class StandardResultsSetPagination(PageNumberPagination):
    """Default pagination returning 20 items per page, configurable up to 100."""

    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100

    def get_page_size(self, request):
        if 'per_page' in request.query_params and self.page_size_query_param not in request.query_params:
            try:
                per_page = int(request.query_params['per_page'])
                if per_page > 0:
                    return min(per_page, self.max_page_size)
            except (TypeError, ValueError):
                pass
        return super().get_page_size(request)

    def get_paginated_response(self, data):
        page_size = self.get_page_size(self.request) or self.page_size
        return Response(
            {
                'count': self.page.paginator.count,
                'next': self.get_next_link(),
                'previous': self.get_previous_link(),
                'results': data,
                'data': data,
                'meta': {
                    'total': self.page.paginator.count,
                    'page': self.page.number,
                    'per_page': page_size,
                    'last_page': self.page.paginator.num_pages,
                },
            }
        )
