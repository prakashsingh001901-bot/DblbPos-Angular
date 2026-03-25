import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { environment } from '@environments/environment';

@Component({
  selector: 'app-default-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './default-dashboard.component.html',
  styleUrls: ['./default-dashboard.component.scss']
})
export class DefaultDashboardComponent implements OnInit {
  companyName = '';
  warehouseName = '';
  constructor(private http: HttpClient) {}
  ngOnInit(): void {
    const api = `${environment.apiUrl}/${environment.apiVersion}`;
    this.http.get<any>(`${api}/Dashboard`).subscribe(res => {
      if (res?.success && res?.data) {
        this.companyName = res.data.company?.companyName ?? '';
        this.warehouseName = res.data.warehouse?.name ?? '';
      }
    });
  }
}
